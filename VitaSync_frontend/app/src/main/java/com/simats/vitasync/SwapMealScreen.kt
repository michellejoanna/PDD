package com.simats.vitasync

import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import com.simats.vitasync.apidata.NutritionPlanItem
import com.simats.vitasync.apidata.SwapMealRequest
import com.simats.vitasync.apidata.UpdateNutritionRequest
import com.simats.vitasync.service.RetrofitClient
import com.simats.vitasync.ui.theme.BrandOrange
import com.simats.vitasync.ui.theme.TextPrimary
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SwapMealScreen(navController: NavController, mealType: String, targetCals: Int) {
    val context = LocalContext.current
    val sharedPrefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)
    val userId = sharedPrefs.getInt("USER_ID", -1)
    val coroutineScope = rememberCoroutineScope()

    var options by remember { mutableStateOf<List<NutritionPlanItem>>(emptyList()) }
    var isLoading by remember { mutableStateOf(true) }
    var isSaving by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        if (userId != -1) {
            try {
                val response = RetrofitClient.api.getSwapOptions(SwapMealRequest(userId, mealType, targetCals))
                if (response.isSuccessful) options = response.body()?.options ?: emptyList()
            } catch (e: Exception) {} finally { isLoading = false }
        }
    }

    fun applySwap(selectedMeal: NutritionPlanItem) {
        isSaving = true
        coroutineScope.launch {
            try {
                // FIX: Retrieve the devOffset and pass it to getBlueprint!
                val devOffset = sharedPrefs.getInt("DEV_TIME_OFFSET", 0)
                val oldBlueprint = RetrofitClient.api.getBlueprint(userId, devOffset)

                if (oldBlueprint.isSuccessful && oldBlueprint.body()?.nutrition_plan != null) {
                    val currentMeals = oldBlueprint.body()!!.nutrition_plan!!.toMutableList()
                    val index = currentMeals.indexOfFirst { it.meal_type.equals(mealType, ignoreCase = true) }
                    if (index != -1) {
                        currentMeals[index] = selectedMeal
                        val saveResponse = RetrofitClient.api.updateNutrition(UpdateNutritionRequest(userId, currentMeals))
                        if (saveResponse.isSuccessful) {
                            Toast.makeText(context, "Meal Swapped Successfully!", Toast.LENGTH_SHORT).show()
                            navController.popBackStack()
                        }
                    }
                }
            } catch (e: Exception) {
                Toast.makeText(context, "Error saving swap.", Toast.LENGTH_SHORT).show()
            } finally { isSaving = false }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Swap $mealType", fontWeight = FontWeight.Bold) },
                navigationIcon = { IconButton(onClick = { navController.popBackStack() }) { Icon(Icons.Default.ArrowBack, "Back") } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color(0xFFFAFAFA))
            )
        },
        containerColor = Color(0xFFFAFAFA)
    ) { innerPadding ->
        Box(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
            if (isLoading || isSaving) {
                Column(modifier = Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    CircularProgressIndicator(color = BrandOrange)
                    Spacer(modifier = Modifier.height(16.dp))
                    Text(if (isLoading) "AI is crafting alternatives..." else "Saving Blueprint...", color = Color.Gray)
                }
            } else {
                LazyColumn(modifier = Modifier.padding(24.dp)) {
                    item { Text("Select an Alternative", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary) }
                    item { Spacer(modifier = Modifier.height(8.dp)) }
                    item { Text("These options match your target of $targetCals calories.", color = Color.Gray, fontSize = 14.sp) }
                    item { Spacer(modifier = Modifier.height(24.dp)) }

                    items(options.size) { index ->
                        val meal = options[index]
                        Surface(modifier = Modifier.fillMaxWidth().padding(bottom = 16.dp), shadowElevation = 4.dp, shape = RoundedCornerShape(16.dp), color = Color.White) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Text(meal.food, fontWeight = FontWeight.Bold, fontSize = 18.sp, color = BrandOrange)
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(meal.description ?: "", fontSize = 14.sp, color = Color.DarkGray, lineHeight = 20.sp)
                                Spacer(modifier = Modifier.height(12.dp))
                                Button(
                                    onClick = { applySwap(meal) },
                                    modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFE8F5E9)), shape = RoundedCornerShape(8.dp)
                                ) {
                                    Text("Select This Meal", color = Color(0xFF2E7D32), fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}