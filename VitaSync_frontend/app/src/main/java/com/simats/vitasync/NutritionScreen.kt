package com.simats.vitasync

import android.content.ContentValues
import android.content.Context
import android.graphics.Paint
import android.graphics.pdf.PdfDocument
import android.os.Environment
import android.provider.MediaStore
import android.widget.Toast
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.navigation.NavController
import androidx.navigation.compose.rememberNavController
import com.airbnb.lottie.compose.*
import com.simats.vitasync.apidata.GoalFeasibilityRequest
import com.simats.vitasync.apidata.NutritionPlanItem
import com.simats.vitasync.apidata.WeeklyUpdateRequest
import com.simats.vitasync.service.RetrofitClient
import com.simats.vitasync.ui.theme.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

data class MacroData(val current: Float, val target: Float)

// Enum to strictly track Meal Status
enum class MealStatus { PENDING, WARNING, MISSED, COMPLETED }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NutritionScreen(navController: NavController) {
    val context = LocalContext.current
    val sharedPrefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)

    val hasHeight = sharedPrefs.getString("HEIGHT", "")?.isNotEmpty() == true
    val hasWeight = sharedPrefs.getString("WEIGHT", "")?.isNotEmpty() == true
    val hasRegion = sharedPrefs.getString("REGION", "")?.isNotEmpty() == true
    val hasDob = sharedPrefs.getString("DOB", "")?.isNotEmpty() == true
    val hasGender = sharedPrefs.getString("GENDER", "")?.isNotEmpty() == true
    val isProfileComplete = hasHeight && hasWeight && hasRegion && hasDob && hasGender

    val userId = sharedPrefs.getInt("USER_ID", -1)

    // UI States: 0 = No Goal, 1 = Active Plan, 2 = Day 8 Lockout, 3 = Goal Achieved Victory!
    var uiState by remember { mutableStateOf(0) }
    var isLoadingData by remember { mutableStateOf(true) }
    var showGoalSheet by remember { mutableStateOf(false) }

    var showConfetti by remember { mutableStateOf(false) }
    var showDoctorDialog by remember { mutableStateOf(false) }
    var showSuccessConfirmDialog by remember { mutableStateOf(false) }
    var doctorFeedbackMessage by remember { mutableStateOf("") }

    // State variables to pass to the Dashboard
    var currentMacros by remember { mutableStateOf(floatArrayOf(0f, 0f, 0f, 0f)) } // Cals, Pro, Carb, Fat
    var mealsData by remember { mutableStateOf<List<NutritionPlanItem>>(emptyList()) }
    var loggedFoodsData by remember { mutableStateOf<List<String>>(emptyList()) } // NEW: Holds the DB Array
    val coroutineScope = rememberCoroutineScope()

    // Unified fetch function
    fun loadBlueprint() {
        isLoadingData = true
        coroutineScope.launch {
            if (userId != -1 && isProfileComplete) {
                try {
                    val devOffset = sharedPrefs.getInt("DEV_TIME_OFFSET", 0) // NEW: Get local offset
                    val response = RetrofitClient.api.getBlueprint(userId, devOffset)
                    if (response.isSuccessful && response.body()?.fitness_plan != null) {
                        mealsData = response.body()!!.nutrition_plan ?: emptyList()
                        loggedFoodsData = response.body()!!.logged_foods ?: emptyList() // FIX: Read DB Array

                        // FIX: Read true macros from the SQL Database instead of local SharedPreferences
                        // This ensures your macro progress survives logouts and app restarts!
                        val serverCals = response.body()!!.consumed_calories?.toFloat() ?: 0f
                        val serverPro = response.body()!!.protein_g ?: 0f
                        val serverCarbs = response.body()!!.carbs_g ?: 0f
                        val serverFats = response.body()!!.fats_g ?: 0f

                        currentMacros = floatArrayOf(serverCals, serverPro, serverCarbs, serverFats)

                        // PHASE 31: Schedule Meal Alarms (Time + 30 mins)

                        // PHASE 38 CRASH FIX: Safely wrap the scheduler in case the NotificationScheduler file is missing from the project path!
                        try {
                            com.simats.vitasync.service.NotificationScheduler.scheduleMealAlarms(context, mealsData)
                        } catch (e: NoClassDefFoundError) {
                            e.printStackTrace()
                        } catch (e: Exception) {
                            e.printStackTrace()
                        }

                        // PHASE 37 FIX: Developer Testing Mode Override
                        val isTestingDay8 = sharedPrefs.getBoolean("FORCE_DAY_8_TEST", false)

                        // PHASE 16: Auto-Trigger Check-In Lockout (OR TEST MODE)
                        if (response.body()!!.needs_checkin == true || isTestingDay8) {
                            uiState = 2
                        } else if (uiState != 2 && uiState != 3) {
                            uiState = 1
                        }
                    } else {
                        uiState = 0
                    }
                } catch (e: Exception) {
                    if (uiState != 2 && uiState != 3) uiState = 0
                } finally {
                    isLoadingData = false
                }
            } else {
                isLoadingData = false
            }
        }
    }

    LaunchedEffect(navController.currentBackStackEntry) {
        loadBlueprint()
    }

    // Global Check for other tabs setting the Victory flag
    LaunchedEffect(Unit) {
        if (sharedPrefs.getBoolean("GOAL_ACHIEVED_GLOBAL", false)) {
            uiState = 3
        }
    }

    Box(modifier = Modifier.fillMaxSize().background(Color(0xFFFAFAFA))) {
        if (isLoadingData) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = BrandOrange)
            }
        } else if (!isProfileComplete) {
            ProfileLockedState(navController)
        } else {
            when (uiState) {
                0 -> EmptyGoalSetupState { showGoalSheet = true }
                1 -> ActiveNutritionDashboard(
                    userId = userId,
                    sharedPrefs = sharedPrefs,
                    navController = navController,
                    meals = mealsData,
                    loggedFoods = loggedFoodsData,
                    currentMacros = currentMacros,
                    onGoalCancelled = { uiState = 0 },
                    onReload = { loadBlueprint() } // NEW: Pass the reload function down!
                )
                2 -> Day8LockoutState(
                    userId = userId,
                    onCheckInComplete = { achieved ->
                        if (achieved) {
                            // Wipe the SharedPreferences so they can start fresh
                            sharedPrefs.edit().putBoolean("GOAL_ACHIEVED_GLOBAL", true).apply()
                            uiState = 3 // Victory!
                        } else {
                            loadBlueprint() // Load Week 2
                            uiState = 1
                        }
                    }
                )
                3 -> GoalSuccessCelebration(
                    onSetNewGoal = {
                        sharedPrefs.edit().remove("GOAL_ACHIEVED_GLOBAL").apply()
                        coroutineScope.launch {
                            try { RetrofitClient.api.cancelGoal(hashMapOf("user_id" to userId)) } catch (e: Exception) {}
                        }
                        uiState = 0
                    }
                )
            }
        }

        if (showGoalSheet) {
            ModalBottomSheet(
                onDismissRequest = { showGoalSheet = false },
                sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
                containerColor = Color.White
            ) {
                GoalSetupBottomSheet(
                    userId = userId,
                    onSuccess = {
                        showGoalSheet = false
                        showSuccessConfirmDialog = true
                    },
                    onFailure = { feedback ->
                        doctorFeedbackMessage = feedback
                        showDoctorDialog = true
                    }
                )
            }
        }

        if (showDoctorDialog) {
            DoctorFeedbackDialog(feedback = doctorFeedbackMessage, onDismiss = { showDoctorDialog = false })
        }

        if (showSuccessConfirmDialog) {
            var confirmInput by remember { mutableStateOf("") }

            Dialog(onDismissRequest = { showSuccessConfirmDialog = false }) {
                Surface(shape = RoundedCornerShape(24.dp), color = Color.White, modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                    Column(modifier = Modifier.padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Box(modifier = Modifier.size(80.dp).background(Color(0xFFE8F5E9), CircleShape), contentAlignment = Alignment.Center) {
                            Icon(Icons.Default.CheckCircle, contentDescription = "Success", tint = Color(0xFF4CAF50), modifier = Modifier.size(40.dp))
                        }
                        Spacer(modifier = Modifier.height(16.dp))
                        Text("Goal Achievable!", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
                        Spacer(modifier = Modifier.height(12.dp))
                        Text("Your goal is biologically safe. Shall I create the Master Blueprint for it? Type 'yes' to proceed.", textAlign = TextAlign.Center, color = Color.DarkGray, fontSize = 14.sp)
                        Spacer(modifier = Modifier.height(16.dp))

                        OutlinedTextField(
                            value = confirmInput, onValueChange = { confirmInput = it },
                            modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp),
                            placeholder = { Text("Type 'yes' or 'no'") }
                        )
                        Spacer(modifier = Modifier.height(24.dp))

                        Button(
                            onClick = {
                                if (confirmInput.trim().lowercase() == "yes") {

                                    // FIX: Deep Memory Wipe! Erase old goal data, protect Home Page!
                                    val editor = sharedPrefs.edit()
                                    sharedPrefs.all.keys.forEach { key ->
                                        if (key.startsWith("COMPLETED_") ||
                                            key.startsWith("REMAINING_REPS_") ||
                                            key.startsWith("CALORIES_BURNED_") ||
                                            key.startsWith("EXERCISE_") ||
                                            key.startsWith("MEAL_COMPLETED_") ||
                                            key.startsWith("SCANNED_EXTRA_") ||
                                            key.startsWith("ACTIVE_SECONDS_") ||
                                            key.startsWith("EXPECTED_EXERCISE_") ||
                                            key.startsWith("LOCAL_MACRO_")) {
                                            editor.remove(key)
                                        }
                                    }
                                    // NEW: Permanently destroy developer test flags!
                                    editor.remove("FORCE_DAY_8_TEST")
                                    editor.remove("GOAL_ACHIEVED_GLOBAL")
                                    editor.apply()

                                    showSuccessConfirmDialog = false
                                    showConfetti = true
                                    loadBlueprint()
                                } else if (confirmInput.trim().lowercase() == "no") {
                                    coroutineScope.launch {
                                        try { RetrofitClient.api.cancelGoal(hashMapOf("user_id" to userId)) } catch (e: Exception) {}
                                    }
                                    showSuccessConfirmDialog = false
                                } else {
                                    Toast.makeText(context, "Please type 'yes' or 'no'", Toast.LENGTH_SHORT).show()
                                }
                            },
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = BrandOrange)
                        ) {
                            Text("Confirm", fontWeight = FontWeight.Bold, color = Color.White)
                        }
                    }
                }
            }
        }

        if (showConfetti) {
            val composition by rememberLottieComposition(LottieCompositionSpec.Url("https://lottie.host/29e7019e-e819-4cb5-9856-11f26f28cf69/oFqA8V33Fk.json"))
            LottieAnimation(
                composition = composition,
                iterations = 1,
                modifier = Modifier.fillMaxSize(),
                alignment = Alignment.TopCenter
            )
            LaunchedEffect(Unit) {
                delay(3500)
                showConfetti = false
            }
        }
    }
}

// --- NEW COMPOSABLES ---

@Composable
fun Day8LockoutState(userId: Int, onCheckInComplete: (Boolean) -> Unit) {
    val context = LocalContext.current
    var showDialog by remember { mutableStateOf(false) }

    // NEW: Dynamic Week Math
    val sharedPrefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)
    val daysActive = sharedPrefs.getInt("DAYS_ACTIVE_GLOBAL", 0)
    val completedWeek = if (daysActive > 0) (daysActive / 7) else 1
    val nextWeek = completedWeek + 1

    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Icon(Icons.Default.LockClock, contentDescription = null, tint = BrandOrange, modifier = Modifier.size(80.dp))
        Spacer(modifier = Modifier.height(24.dp))
        Text("Week $completedWeek Complete!", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
        Spacer(modifier = Modifier.height(12.dp))
        Text("Your weekly schedule is locked. Please submit your mandatory AI Check-In Report to unlock Week $nextWeek or claim your victory!", textAlign = TextAlign.Center, color = Color.Gray, lineHeight = 22.sp)
        Spacer(modifier = Modifier.height(40.dp))
        Button(
            onClick = {
                val prefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)

                // Clean the strings (e.g., "75kg" -> 75.0) and verify math instantly
                val currentWeight = prefs.getString("WEIGHT", "0")?.replace(Regex("[^\\d.]"), "")?.toFloatOrNull() ?: 0f
                val targetWeight = prefs.getString("TARGET_WEIGHT", "0")?.replace(Regex("[^\\d.]"), "")?.toFloatOrNull() ?: 0f
                val isLoss = prefs.getString("CURRENT_GOAL_TYPE", "")?.lowercase(Locale.getDefault())?.contains("lose") ?: true

                val achieved = if (targetWeight > 0f) {
                    if (isLoss) currentWeight <= targetWeight else currentWeight >= targetWeight
                } else false

                if (achieved) {
                    onCheckInComplete(true) // Instant Victory! No API loading needed!
                } else {
                    showDialog = true // Trigger the AI Feedback Doctor popup
                }
            },
            modifier = Modifier.fillMaxWidth().height(56.dp), colors = ButtonDefaults.buttonColors(containerColor = BrandOrange), shape = RoundedCornerShape(16.dp)
        ) {
            Text("Submit Weekly Report", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color.White)
        }
    }

    if (showDialog) {
        var feedbackInput by remember { mutableStateOf("") }
        var isUpdating by remember { mutableStateOf(false) }
        val coroutineScope = rememberCoroutineScope()

        Dialog(onDismissRequest = { showDialog = false }) {
            Surface(shape = RoundedCornerShape(24.dp), color = Color.White, modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                Column(modifier = Modifier.padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(modifier = Modifier.size(60.dp).background(Color(0xFFE3F2FD), CircleShape), contentAlignment = Alignment.Center) {
                        Icon(Icons.Default.TrendingUp, contentDescription = null, tint = Color(0xFF1E88E5), modifier = Modifier.size(30.dp))
                    }
                    Spacer(modifier = Modifier.height(16.dp))
                    Text("Official AI Check-In", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
                    Spacer(modifier = Modifier.height(8.dp))
                    Text("IMPORTANT: Update your current weight in your Profile before submitting! Then, provide feedback on the diet and workouts.", textAlign = TextAlign.Center, color = Color.DarkGray, fontSize = 14.sp)
                    Spacer(modifier = Modifier.height(16.dp))

                    OutlinedTextField(
                        value = feedbackInput, onValueChange = { feedbackInput = it },
                        modifier = Modifier.fillMaxWidth().height(100.dp),
                        shape = RoundedCornerShape(12.dp),
                        placeholder = { Text("e.g., 'Squats are too hard, and no non-veg please.'") }
                    )
                    Spacer(modifier = Modifier.height(24.dp))

                    Button(
                        onClick = {
                            isUpdating = true
                            coroutineScope.launch {
                                try {
                                    val request = WeeklyUpdateRequest(userId, feedbackInput)
                                    val response = RetrofitClient.api.weeklyUpdate(request)
                                    if (response.isSuccessful) {
                                        // PHASE 37/38 FIX: Clear test flag AND wipe volatile Goal Ledger for a fresh Week 2!
                                        val prefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)
                                        val editor = prefs.edit()

                                        // PHASE 39 FIX: Set the Macro Offset for the new week
                                        val todayKey = SimpleDateFormat("yyyyMMdd", Locale.getDefault()).format(Date())

                                        // SAFE WIPE: Erase old goal data, protect Home Page!
                                        // FIX: Use 'prefs' instead of 'sharedPrefs' here to solve the 50 compilation errors!
                                        prefs.all.keys.forEach { key ->
                                            if (key.startsWith("COMPLETED_") ||
                                                key.startsWith("REMAINING_REPS_") ||
                                                key.startsWith("CALORIES_BURNED_") ||
                                                key.startsWith("EXERCISE_") ||
                                                key.startsWith("MEAL_COMPLETED_") ||
                                                key.startsWith("SCANNED_EXTRA_") ||
                                                key.startsWith("ACTIVE_SECONDS_") ||
                                                key.startsWith("EXPECTED_EXERCISE_") ||
                                                key.startsWith("LOCAL_MACRO_")) {
                                                editor.remove(key)
                                            }
                                        }
                                        // NEW: Permanently destroy developer test flags!
                                        editor.remove("FORCE_DAY_8_TEST")
                                        editor.remove("GOAL_ACHIEVED_GLOBAL")
                                        editor.apply()

                                        val achieved = response.body()?.goal_achieved == true
                                        Toast.makeText(context, response.body()?.ai_response ?: "Updated!", Toast.LENGTH_LONG).show()
                                        showDialog = false
                                        onCheckInComplete(achieved)
                                    } else {
                                        // NEW: Extract and display the exact error message from the Python server!
                                        val errorString = response.errorBody()?.string() ?: ""
                                        var errorMessage = "Update Failed. Please try again."
                                        try {
                                            val jsonObject = org.json.JSONObject(errorString)
                                            errorMessage = jsonObject.getString("message")
                                        } catch (e: Exception) {}

                                        Toast.makeText(context, errorMessage, Toast.LENGTH_LONG).show()
                                    }
                                } catch (e: Exception) {
                                    Toast.makeText(context, "Network Error: Could not reach the server.", Toast.LENGTH_SHORT).show()
                                } finally { isUpdating = false }
                            }
                        },
                        modifier = Modifier.fillMaxWidth().height(50.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = BrandOrange),
                        enabled = !isUpdating && feedbackInput.isNotBlank()
                    ) {
                        if (isUpdating) CircularProgressIndicator(color = Color.White, modifier = Modifier.size(24.dp))
                        else Text("Submit & Analyze", fontWeight = FontWeight.Bold, color = Color.White)
                    }
                }
            }
        }
    }
}

@Composable
fun GoalSuccessCelebration(onSetNewGoal: () -> Unit) {
    val context = LocalContext.current
    val sharedPrefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)

    // Fetch statistics
    val daysActive = sharedPrefs.getInt("DAYS_ACTIVE_GLOBAL", 0)
    val completedWeek = if (daysActive > 0) (daysActive / 7) else 1
    val currentGoal = sharedPrefs.getString("CURRENT_GOAL_TYPE", "Improve Health")?.uppercase(Locale.getDefault()) ?: "IMPROVE HEALTH"
    val targetWeight = sharedPrefs.getString("TARGET_WEIGHT", "--") ?: "--"

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFFFAFAFA))
            .padding(bottom = 100.dp), // FIX: Reverted to standard bottom padding to leave room for the navigation bar
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center // FIX: Centers the entire block together, pulling the button up and away from the camera FAB!
    ) {
        // FIX: Wrapped in a Box to reserve the 200dp space even while downloading, preventing layout jumps
        Box(modifier = Modifier.size(200.dp), contentAlignment = Alignment.Center) {
            // FIX: Verified reliable public Trophy/Sparks animation URL
            val composition by rememberLottieComposition(LottieCompositionSpec.Url("https://assets3.lottiefiles.com/packages/lf20_touohxv0.json"))
            val progress by animateLottieCompositionAsState(composition, iterations = LottieConstants.IterateForever)
            LottieAnimation(composition = composition, progress = { progress }, modifier = Modifier.fillMaxSize())
        }

        Spacer(modifier = Modifier.height(8.dp))
        Text("VICTORY!", fontSize = 36.sp, fontWeight = FontWeight.Black, color = BrandOrange, letterSpacing = 2.sp)
        Spacer(modifier = Modifier.height(8.dp))
        Text("Your discipline has transformed your metrics.", textAlign = TextAlign.Center, color = Color.Gray, fontSize = 16.sp, modifier = Modifier.padding(horizontal = 32.dp))
        Spacer(modifier = Modifier.height(24.dp))

        // Stylish Statistics Card
        Surface(
            modifier = Modifier.fillMaxWidth(0.85f).shadow(15.dp, RoundedCornerShape(24.dp), spotColor = Color(0x33000000)),
            shape = RoundedCornerShape(24.dp),
            color = Color.White
        ) {
            Column(modifier = Modifier.padding(24.dp)) {
                Text("FINAL METRICS", fontSize = 12.sp, fontWeight = FontWeight.ExtraBold, color = Color.LightGray, letterSpacing = 1.sp)
                Spacer(modifier = Modifier.height(16.dp))

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Objective", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = Color.DarkGray)
                    Text(currentGoal, fontSize = 16.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                }
                Spacer(modifier = Modifier.height(12.dp))
                HorizontalDivider(color = Color(0xFFF5F5F5))
                Spacer(modifier = Modifier.height(12.dp))

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Target Hit", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = Color.DarkGray)
                    Text("$targetWeight", fontSize = 18.sp, fontWeight = FontWeight.ExtraBold, color = Color(0xFF4CAF50))
                }
                Spacer(modifier = Modifier.height(12.dp))
                HorizontalDivider(color = Color(0xFFF5F5F5))
                Spacer(modifier = Modifier.height(12.dp))

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Time Taken", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = Color.DarkGray)
                    Text("$completedWeek Week(s)", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = BrandOrange)
                }
            }
        }

        Spacer(modifier = Modifier.height(40.dp)) // FIX: Removed weight(1f), using a fixed height to keep the button tightly grouped with the card!

        Button(
            onClick = onSetNewGoal,
            modifier = Modifier.fillMaxWidth(0.85f).height(56.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent),
            contentPadding = PaddingValues(),
            shape = RoundedCornerShape(16.dp)
        ) {
            Box(modifier = Modifier.fillMaxSize().background(Brush.linearGradient(listOf(BrandYellow, BrandOrange))), contentAlignment = Alignment.Center) {
                Text("Establish Next Milestone", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color.White)
            }
        }
    }
}
// --- EXISTING COMPOSABLES ---

@Composable
fun ProfileLockedState(navController: NavController) {
    Column(
        modifier = Modifier.fillMaxSize().padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Box(modifier = Modifier.size(100.dp).background(Color(0xFFFFF3E0), CircleShape), contentAlignment = Alignment.Center) {
            Icon(Icons.Default.MedicalInformation, contentDescription = null, tint = BrandOrange, modifier = Modifier.size(48.dp))
        }
        Spacer(modifier = Modifier.height(24.dp))
        Text("Clinical Profile Required", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
        Spacer(modifier = Modifier.height(12.dp))
        Text("To act as your personal coach and doctor, VitaSync needs your Height, Weight, Age, Gender, and Region to prescribe a safe schedule.", textAlign = TextAlign.Center, color = Color.Gray, lineHeight = 22.sp)
        Spacer(modifier = Modifier.height(32.dp))
        Button(
            onClick = {
                navController.navigate("profile") {
                    popUpTo(navController.graph.startDestinationId) { saveState = true }
                    launchSingleTop = true
                    restoreState = true
                }
            },
            modifier = Modifier.fillMaxWidth().height(50.dp), colors = ButtonDefaults.buttonColors(containerColor = BrandOrange)
        ) {
            Text("Complete Profile", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = Color.White)
        }
    }
}

@Composable
fun EmptyGoalSetupState(onSetGoalClick: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Icon(Icons.Default.HealthAndSafety, contentDescription = null, tint = BrandOrange, modifier = Modifier.size(80.dp))
        Spacer(modifier = Modifier.height(24.dp))
        Text("Your Personal Coach Awaits", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
        Spacer(modifier = Modifier.height(12.dp))
        Text("Set your physical target. Our AI Doctor will continuously monitor your progress and verify if it's biologically safe.", textAlign = TextAlign.Center, color = Color.Gray, lineHeight = 22.sp)
        Spacer(modifier = Modifier.height(40.dp))
        Button(
            onClick = onSetGoalClick,
            modifier = Modifier.fillMaxWidth().height(56.dp), colors = ButtonDefaults.buttonColors(containerColor = BrandOrange), shape = RoundedCornerShape(16.dp)
        ) {
            Text("Set Your Health Goal", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color.White)
        }
    }
}

@Composable
fun GoalSetupBottomSheet(userId: Int, onSuccess: () -> Unit, onFailure: (String) -> Unit) {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()

    var goalType by remember { mutableStateOf("") }
    var targetValue by remember { mutableStateOf("") }
    var isLoading by remember { mutableStateOf(false) }

    Column(modifier = Modifier.fillMaxWidth().padding(24.dp).padding(bottom = 32.dp)) {
        Text("Define Your Target", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
        Text("Continuous Tracking: We monitor your progress weekly.", fontSize = 14.sp, color = Color.Gray)
        Spacer(modifier = Modifier.height(24.dp))

        OutlinedTextField(
            value = goalType, onValueChange = { goalType = it },
            label = { Text("Goal (e.g., Lose Weight, Build Thighs)") },
            modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp),
            enabled = !isLoading
        )
        Spacer(modifier = Modifier.height(16.dp))
        OutlinedTextField(
            value = targetValue, onValueChange = { targetValue = it },
            label = { Text("Target (e.g., 65kg)") },
            modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp),
            enabled = !isLoading
        )

        Spacer(modifier = Modifier.height(32.dp))
        Button(
            onClick = {
                if (userId == -1) {
                    Toast.makeText(context, "User ID missing. Please relogin.", Toast.LENGTH_SHORT).show()
                    return@Button
                }
                if (goalType.isBlank() || targetValue.isBlank()) {
                    Toast.makeText(context, "Please fill all fields", Toast.LENGTH_SHORT).show()
                    return@Button
                }

                isLoading = true
                coroutineScope.launch {
                    try {
                        val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault())
                        val startDate = sdf.format(Date())
                        val request = GoalFeasibilityRequest(userId, goalType, targetValue, startDate, "Continuous Tracking")
                        val response = RetrofitClient.api.checkFeasibility(request)

                        if (response.isSuccessful && response.body() != null) {
                            val data = response.body()!!
                            if (data.is_feasible == true) {
                                // FIX: Initialize SharedPreferences using the local context first!
                                val prefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)
                                prefs.edit()
                                    .putString("TARGET_WEIGHT", targetValue)
                                    .putString("CURRENT_GOAL_TYPE", goalType)
                                    .apply()

                                // NEW: Show the custom Demo Data feedback Toast from Python!
                                Toast.makeText(context, data.feedback ?: "Goal set successfully!", Toast.LENGTH_LONG).show()

                                onSuccess()
                            } else {
                                onFailure(data.feedback ?: "This goal may be unsafe.")
                            }
                        } else {
                            Toast.makeText(context, "AI Analysis failed.", Toast.LENGTH_SHORT).show()
                        }
                    } catch (e: Exception) {
                        Toast.makeText(context, "Network Error: ${e.message}", Toast.LENGTH_SHORT).show()
                    } finally {
                        isLoading = false
                    }
                }
            },
            modifier = Modifier.fillMaxWidth().height(56.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent),
            contentPadding = PaddingValues(),
            shape = RoundedCornerShape(16.dp),
            enabled = !isLoading
        ) {
            Box(modifier = Modifier.fillMaxSize().background(Brush.linearGradient(listOf(BrandYellow, BrandOrange))), contentAlignment = Alignment.Center) {
                if (isLoading) {
                    CircularProgressIndicator(color = Color.White, modifier = Modifier.size(24.dp), strokeWidth = 3.dp)
                } else {
                    Text("Verify Feasibility", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color.White)
                }
            }
        }
    }
}

@Composable
fun DoctorFeedbackDialog(feedback: String, onDismiss: () -> Unit) {
    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = Color.White,
            modifier = Modifier.fillMaxWidth().padding(16.dp).shadow(20.dp, RoundedCornerShape(24.dp))
        ) {
            Column(
                modifier = Modifier.padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Box(
                    modifier = Modifier.size(80.dp).background(Color(0xFFFFF3E0), CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Default.MedicalServices, contentDescription = "Doctor", tint = BrandOrange, modifier = Modifier.size(40.dp))
                }
                Spacer(modifier = Modifier.height(16.dp))
                Text(text = "Medical Review", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
                Spacer(modifier = Modifier.height(12.dp))
                Text(
                    text = feedback,
                    fontSize = 15.sp, color = Color.DarkGray, textAlign = TextAlign.Center, lineHeight = 22.sp,
                    modifier = Modifier.background(Color(0xFFF5F5F5), RoundedCornerShape(12.dp)).padding(16.dp)
                )
                Spacer(modifier = Modifier.height(24.dp))
                Button(
                    onClick = onDismiss,
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = BrandOrange),
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Text("Revise Goal", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = Color.White)
                }
            }
        }
    }
}

@Composable
fun ActiveNutritionDashboard(
    userId: Int, sharedPrefs: android.content.SharedPreferences, navController: NavController,
    meals: List<NutritionPlanItem>, loggedFoods: List<String>, currentMacros: FloatArray,
    onGoalCancelled: () -> Unit,
    onReload: () -> Unit // NEW: Receive the reload function!
) {
    val context = LocalContext.current
    var showCancelDialog by remember { mutableStateOf(false) }
    var showCustomizeMenu by remember { mutableStateOf(false) }

    // FIX: Apply the Dev Offset to the ticking clock so the UI knows it's in the future!
    val devOffset = sharedPrefs.getInt("DEV_TIME_OFFSET", 0)
    val offsetMillis = devOffset * 86400000L // Days to Milliseconds
    var currentTimeMillis by remember { mutableStateOf(System.currentTimeMillis() + offsetMillis) }

    LaunchedEffect(devOffset) {
        while (true) {
            currentTimeMillis = System.currentTimeMillis() + offsetMillis
            delay(1000)
        }
    }

    val weight = sharedPrefs.getString("WEIGHT", "70")?.toFloatOrNull() ?: 70f
    val height = sharedPrefs.getString("HEIGHT", "170")?.toFloatOrNull() ?: 170f
    val isFemale = sharedPrefs.getString("GENDER", "Male") == "Female"
    val age = 25
    val bmr = if(isFemale) (10 * weight) + (6.25f * height) - (5 * age) - 161 else (10 * weight) + (6.25f * height) - (5 * age) + 5
    val tdee = bmr * 1.2f
    val targetCals = tdee - 400f
    val targetPro = weight * 2f
    val targetCarb = (targetCals * 0.4f) / 4f

    // NEW: Safely pull the user's actual saved goal from memory!
    val currentGoal = sharedPrefs.getString("CURRENT_GOAL_TYPE", "Maintain Health")?.uppercase() ?: "MAINTAIN HEALTH"
    val targetWeight = sharedPrefs.getString("TARGET_WEIGHT", "--") ?: "--"

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 24.dp),
        contentPadding = PaddingValues(top = 24.dp, bottom = 120.dp)
    ) {
        item { NutritionHeader() }
        item { Spacer(modifier = Modifier.height(16.dp)) }

        // NEW: Active Protocol Banner so you always see your specific Goal and Target!
        item {
            Surface(
                modifier = Modifier.fillMaxWidth().shadow(4.dp, RoundedCornerShape(12.dp), spotColor = Color.LightGray),
                color = Color(0xFFFFF3E0), shape = RoundedCornerShape(12.dp)
            ) {
                Row(modifier = Modifier.padding(16.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column {
                        Text("ACTIVE PROTOCOL", fontSize = 10.sp, fontWeight = FontWeight.Black, color = BrandOrange, letterSpacing = 1.sp)
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(currentGoal, fontSize = 16.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text("TARGET", fontSize = 10.sp, fontWeight = FontWeight.Black, color = Color.Gray, letterSpacing = 1.sp)
                        Spacer(modifier = Modifier.height(4.dp))
                        Text("$targetWeight", fontSize = 18.sp, fontWeight = FontWeight.ExtraBold, color = BrandOrange)
                    }
                }
            }
        }
        item { Spacer(modifier = Modifier.height(24.dp)) }

        item {
            Surface(modifier = Modifier.fillMaxWidth().clickable { navController.navigate("breathing") }, color = Color(0xFFF3E5F5), shape = RoundedCornerShape(16.dp)) {
                Row(modifier = Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(modifier = Modifier.size(40.dp).background(Color(0xFFBA68C8), CircleShape), contentAlignment = Alignment.Center) {
                        Icon(Icons.Default.SelfImprovement, null, tint = Color.White)
                    }
                    Spacer(modifier = Modifier.width(16.dp))
                    Column {
                        Text("Stress Relief & Focus", fontWeight = FontWeight.Bold, color = Color(0xFF6A1B9A))
                        Text("Tap to begin a mindful breathing session.", fontSize = 12.sp, color = Color.DarkGray)
                    }
                }
            }
        }
        item { Spacer(modifier = Modifier.height(24.dp)) }

        item {
            MacroSummaryCard(
                calories = MacroData(currentMacros[0], targetCals),
                protein = MacroData(currentMacros[1], targetPro),
                carbs = MacroData(currentMacros[2], targetCarb),
                onClick = { showCancelDialog = true }
            )
        }
        item { Spacer(modifier = Modifier.height(32.dp)) }

        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Today's Blueprint", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = TextPrimary)

                // Premium Dropdown Button
                Box {
                    Surface(
                        modifier = Modifier.clickable { showCustomizeMenu = true },
                        shape = RoundedCornerShape(20.dp),
                        color = Color.White,
                        border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFEEEEEE)),
                        shadowElevation = 2.dp
                    ) {
                        Row(modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.Tune, contentDescription = null, tint = BrandOrange, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Customize", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                        }
                    }

                    DropdownMenu(
                        expanded = showCustomizeMenu,
                        onDismissRequest = { showCustomizeMenu = false },
                        modifier = Modifier.background(Color.White)
                    ) {
                        DropdownMenuItem(text = { Text("Swap Breakfast", fontWeight = FontWeight.Medium) }, onClick = { showCustomizeMenu = false; navController.navigate("swap_meal/Breakfast/${(targetCals*0.3).toInt()}") })
                        DropdownMenuItem(text = { Text("Swap Lunch", fontWeight = FontWeight.Medium) }, onClick = { showCustomizeMenu = false; navController.navigate("swap_meal/Lunch/${(targetCals*0.4).toInt()}") })
                        DropdownMenuItem(text = { Text("Swap Dinner", fontWeight = FontWeight.Medium) }, onClick = { showCustomizeMenu = false; navController.navigate("swap_meal/Dinner/${(targetCals*0.3).toInt()}") })
                    }
                }
            }
        }
        item { Spacer(modifier = Modifier.height(16.dp)) }

        if (meals.isEmpty()) {
            item {
                Column(modifier = Modifier.fillMaxWidth().padding(top = 20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("Waiting for AI Nutrition Plan...", color = Color.Gray, fontSize = 14.sp)
                    Spacer(modifier = Modifier.height(12.dp))
                    CircularProgressIndicator(color = BrandOrange)
                }
            }
        } else {
            // FIX: Apply the Dev Offset to the date key so it checks tomorrow's database!
            val cal = Calendar.getInstance()
            cal.add(Calendar.DAY_OF_YEAR, devOffset)
            val todayKey = SimpleDateFormat("yyyyMMdd", Locale.getDefault()).format(cal.time)

            items(meals.size) { index ->
                val meal = meals[index]

                // FIX: Restored Local Sync! The Wipe script handles the ghost data now, so local flags are perfectly safe and guarantee instant green ticks!
                val isCompleted = loggedFoods.contains(meal.food) || sharedPrefs.getBoolean("MEAL_COMPLETED_${todayKey}_${meal.food}", false)
                val extraFood = sharedPrefs.getString("SCANNED_EXTRA_${todayKey}_${meal.meal_type}", "")

                var displayStatus = MealStatus.PENDING
                var timeRemainingStr = ""
                var displayFoodName = meal.food

                if (isCompleted) {
                    displayStatus = MealStatus.COMPLETED
                    displayFoodName = if (!extraFood.isNullOrEmpty()) "${meal.food} + $extraFood" else meal.food
                } else {
                    if (!extraFood.isNullOrEmpty()) {
                        displayStatus = MealStatus.COMPLETED
                        displayFoodName = extraFood
                    } else {
                        try {
                            val sdf = SimpleDateFormat("hh:mm a", Locale.getDefault())
                            val mealDate = sdf.parse(meal.time)
                            val calMeal = Calendar.getInstance().apply { time = mealDate!! }
                            val now = Calendar.getInstance()

                            // FIX: Apply the Dev Offset to the meal's deadline so it matches the simulated future!
                            val currentDevOffset = sharedPrefs.getInt("DEV_TIME_OFFSET", 0)
                            now.add(Calendar.DAY_OF_YEAR, currentDevOffset)

                            calMeal.set(Calendar.YEAR, now.get(Calendar.YEAR))
                            calMeal.set(Calendar.MONTH, now.get(Calendar.MONTH))
                            calMeal.set(Calendar.DAY_OF_MONTH, now.get(Calendar.DAY_OF_MONTH))

                            val diffMillis = currentTimeMillis - calMeal.timeInMillis

                            if (diffMillis > 0) {
                                if (diffMillis <= 1800000) {
                                    displayStatus = MealStatus.WARNING
                                    val remainingMillis = 1800000 - diffMillis
                                    val m = (remainingMillis / 1000) / 60
                                    val s = (remainingMillis / 1000) % 60
                                    timeRemainingStr = String.format("WARNING: %02d:%02d EXTRA TIME LEFT", m, s)
                                } else {
                                    displayStatus = MealStatus.MISSED
                                }
                            }
                        } catch (e: Exception) { e.printStackTrace() }
                    }
                }

                MealCard(
                    meal = meal.copy(food = displayFoodName),
                    status = displayStatus,
                    timeStr = timeRemainingStr,
                    onClick = {
                        if (displayStatus != MealStatus.MISSED && displayStatus != MealStatus.COMPLETED) {
                            val safeFood = URLEncoder.encode(meal.food, "UTF-8")
                            val safeType = URLEncoder.encode(meal.meal_type, "UTF-8")
                            // PHASE 39 FIX: Use the new strict route
                            navController.navigate("scanner_strict/$safeFood/$safeType")
                        } else if (displayStatus == MealStatus.MISSED) {
                            Toast.makeText(context, "Deadline missed. You cannot verify this meal.", Toast.LENGTH_SHORT).show()
                        }
                    }
                )
                Spacer(modifier = Modifier.height(16.dp))
            }

            // PHASE 37 FIX: Developer Time Machine Buttons
            item { Spacer(modifier = Modifier.height(32.dp)) }
            item {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                    TextButton(
                        onClick = {
                            val currentOffset = sharedPrefs.getInt("DEV_TIME_OFFSET", 0)
                            sharedPrefs.edit().putInt("DEV_TIME_OFFSET", currentOffset + 1).apply()
                            onReload() // FIX: Call the passed parameter instead!
                        }
                    ) { Text("DEV: +1 Day", color = Color.LightGray, fontSize = 12.sp, fontWeight = FontWeight.Bold) }

                    TextButton(
                        onClick = {
                            sharedPrefs.edit().putInt("DEV_TIME_OFFSET", 0).apply()
                            onReload() // FIX: Call the passed parameter instead!
                        }
                    ) { Text("DEV: Reset Time", color = Color.LightGray, fontSize = 12.sp, fontWeight = FontWeight.Bold) }
                }
            }
        }
    }


    if (showCancelDialog) {
        var cancelInput by remember { mutableStateOf("") }
        var isDeleting by remember { mutableStateOf(false) }
        val coroutineScope = rememberCoroutineScope()

        val startWeight = sharedPrefs.getString("WEIGHT", "70") ?: "70"
        val startHeight = sharedPrefs.getString("HEIGHT", "170") ?: "170"
        val currentGoal = sharedPrefs.getString("CURRENT_GOAL_TYPE", "Maintain Health") ?: "Maintain Health"
        val todayKey = SimpleDateFormat("yyyyMMdd", Locale.getDefault()).format(Date())

        Dialog(onDismissRequest = { showCancelDialog = false }) {
            Surface(shape = RoundedCornerShape(24.dp), color = Color.White, modifier = Modifier.fillMaxWidth().fillMaxHeight(0.9f).padding(8.dp)) {
                LazyColumn(modifier = Modifier.padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    item { Text("Medical Blueprint", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary) }
                    item { Spacer(modifier = Modifier.height(8.dp)) }
                    item { Text("Official AI Clinical Summary", color = BrandOrange, fontSize = 12.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp) }
                    item { Spacer(modifier = Modifier.height(24.dp)) }

                    // Starting Stats Card
                    item {
                        Surface(modifier = Modifier.fillMaxWidth(), color = Color(0xFFF5F5F5), shape = RoundedCornerShape(16.dp)) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Text("Patient Profile", fontWeight = FontWeight.ExtraBold, color = TextPrimary, fontSize = 16.sp)
                                Spacer(modifier = Modifier.height(8.dp))
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("Start Weight:", fontSize = 14.sp, color = Color.DarkGray); Text("$startWeight kg", fontWeight = FontWeight.Bold, color = BrandOrange)
                                }
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("Height:", fontSize = 14.sp, color = Color.DarkGray); Text("$startHeight cm", fontWeight = FontWeight.Bold, color = BrandOrange)
                                }
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("Primary Goal:", fontSize = 14.sp, color = Color.DarkGray); Text(currentGoal, fontWeight = FontWeight.Bold, color = BrandOrange)
                                }
                            }
                        }
                    }
                    item { Spacer(modifier = Modifier.height(16.dp)) }

                    // Protocol Details
                    item {
                        Surface(modifier = Modifier.fillMaxWidth(), color = Color(0xFFF5F5F5), shape = RoundedCornerShape(16.dp)) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Text("Prescribed Remedies", fontWeight = FontWeight.ExtraBold, color = TextPrimary, fontSize = 16.sp)
                                Spacer(modifier = Modifier.height(8.dp))
                                Text("Diet Plan", fontWeight = FontWeight.Bold, color = BrandOrange)
                                Text("• Target: ${targetCals.toInt()} kcal/day\n• Macros: ${targetPro.toInt()}g Protein | ${targetCarb.toInt()}g Carbs\n• High-protein meals localized for your region.", fontSize = 13.sp, color = Color.DarkGray, lineHeight = 20.sp)
                                Spacer(modifier = Modifier.height(12.dp))
                                Text("Fitness Schedule", fontWeight = FontWeight.Bold, color = BrandOrange)
                                Text("• ML-Kit Tracked Exercises\n• Core: Squats, Push-ups, Pull-ups, Planks, Russian Twists\n• 7-Day rotating schedule generated by AI.", fontSize = 13.sp, color = Color.DarkGray, lineHeight = 20.sp)
                            }
                        }
                    }

                    item { Spacer(modifier = Modifier.height(32.dp)) }

                    // Export Button
                    item {
                        Button(
                            onClick = {
                                generatePaginatedPdf(context, sharedPrefs, targetCals.toInt(), targetPro.toInt(), targetCarb.toInt(), meals, startWeight, currentGoal)
                            },
                            modifier = Modifier.fillMaxWidth().height(56.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF4CAF50)), shape = RoundedCornerShape(16.dp)
                        ) {
                            Icon(Icons.Default.PictureAsPdf, contentDescription = null, tint = Color.White, modifier = Modifier.size(24.dp))
                            Spacer(modifier = Modifier.width(12.dp))
                            Text("Export Full PDF Report", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                        }
                    }

                    item { Spacer(modifier = Modifier.height(40.dp)) }
                    item { HorizontalDivider(color = Color.LightGray) }
                    item { Spacer(modifier = Modifier.height(24.dp)) }

                    // High Security Deletion Zone
                    item { Text("DANGER ZONE", fontSize = 12.sp, color = Color.Red, fontWeight = FontWeight.Black, letterSpacing = 2.sp) }
                    item { Spacer(modifier = Modifier.height(8.dp)) }
                    item { Text("To wipe your current blueprint and start a fresh plan, type 'delete' below to confirm.", fontSize = 12.sp, color = Color.DarkGray, textAlign = TextAlign.Center) }
                    item { Spacer(modifier = Modifier.height(12.dp)) }

                    item {
                        OutlinedTextField(
                            value = cancelInput, onValueChange = { cancelInput = it },
                            modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp),
                            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Color.Red)
                        )
                    }
                    item { Spacer(modifier = Modifier.height(16.dp)) }
                    item {
                        Button(
                            onClick = {
                                isDeleting = true
                                coroutineScope.launch {
                                    try {
                                        val response = RetrofitClient.api.cancelGoal(hashMapOf("user_id" to userId))
                                        if (response.isSuccessful) {
                                            // PHASE 38/39 FIX: Wipe volatile Goal Ledger upon total cancellation!
                                            val editor = sharedPrefs.edit()
                                            val todayKey = SimpleDateFormat("yyyyMMdd", Locale.getDefault()).format(Date())


                                            // SAFE WIPE: Erase old goal data, protect Home Page!
                                            sharedPrefs.all.keys.forEach { key ->
                                                if (key.startsWith("COMPLETED_") ||
                                                    key.startsWith("REMAINING_REPS_") ||
                                                    key.startsWith("CALORIES_BURNED_") ||
                                                    key.startsWith("EXERCISE_") ||
                                                    key.startsWith("MEAL_COMPLETED_") ||
                                                    key.startsWith("SCANNED_EXTRA_") ||
                                                    key.startsWith("ACTIVE_SECONDS_") ||
                                                    key.startsWith("EXPECTED_EXERCISE_") ||
                                                    key.startsWith("LOCAL_MACRO_")) {
                                                    editor.remove(key)
                                                }
                                            }
                                            editor.apply()

                                            showCancelDialog = false
                                            onGoalCancelled()
                                        }
                                    } catch (e: Exception) {}
                                    isDeleting = false
                                }
                            },
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Color.Red, disabledContainerColor = Color(0xFFFFCDD2)),
                            enabled = cancelInput.trim().lowercase() == "delete" && !isDeleting
                        ) {
                            if (isDeleting) CircularProgressIndicator(color = Color.White, modifier = Modifier.size(24.dp)) else Text("Wipe & Restart Goal", color = Color.White, fontWeight = FontWeight.Bold)
                        }
                    }
                    item { Spacer(modifier = Modifier.height(8.dp)) }
                    item { TextButton(onClick = { showCancelDialog = false }) { Text("Close Window", color = Color.Gray, fontWeight = FontWeight.Bold) } }
                }
            }
        }
    }
}

fun generatePaginatedPdf(
    context: Context, sharedPrefs: android.content.SharedPreferences,
    targetCals: Int, targetPro: Int, targetCarbs: Int,
    meals: List<NutritionPlanItem>, startWeight: String, currentGoal: String
) {
    try {
        val pdfDocument = PdfDocument()
        val pageInfo = PdfDocument.PageInfo.Builder(595, 842, 1).create()
        var page = pdfDocument.startPage(pageInfo)
        var canvas = page.canvas
        val paint = Paint()
        var yPos = 60f

        // Header
        paint.color = android.graphics.Color.parseColor("#F57C00") // BrandOrange
        paint.textSize = 32f; paint.isFakeBoldText = true; canvas.drawText("VITASYNC", 50f, yPos, paint)
        paint.color = android.graphics.Color.BLACK
        paint.textSize = 24f; canvas.drawText("Clinical Medical Blueprint", 220f, yPos, paint); yPos += 20f

        paint.textSize = 12f; paint.isFakeBoldText = false; paint.color = android.graphics.Color.DKGRAY
        val todayKey = SimpleDateFormat("yyyyMMdd", Locale.getDefault()).format(Date())
        canvas.drawText("Generated: $todayKey | Patient ID: ${System.currentTimeMillis() % 100000}", 50f, yPos, paint); yPos += 40f

        // Patient Profile Table
        paint.color = android.graphics.Color.BLACK; paint.textSize = 18f; paint.isFakeBoldText = true; canvas.drawText("Patient Profile & Remedies", 50f, yPos, paint); yPos += 20f

        paint.style = Paint.Style.STROKE; paint.strokeWidth = 1f; paint.color = android.graphics.Color.LTGRAY
        canvas.drawRect(50f, yPos, 545f, yPos + 60f, paint); paint.style = Paint.Style.FILL; paint.color = android.graphics.Color.BLACK

        paint.textSize = 14f; paint.isFakeBoldText = false
        canvas.drawText("Start Weight: $startWeight kg", 60f, yPos + 20f, paint)
        canvas.drawText("Primary Goal: $currentGoal", 60f, yPos + 40f, paint)
        canvas.drawText("Target Macros: ${targetCals}kcal | ${targetPro}g Pro | ${targetCarbs}g Carb", 300f, yPos + 30f, paint)
        yPos += 90f

        // Diet Schedule Table
        paint.textSize = 18f; paint.isFakeBoldText = true; canvas.drawText("7-Day Repeating Diet Schedule", 50f, yPos, paint); yPos += 20f

        // Draw Table Header
        paint.color = android.graphics.Color.parseColor("#F5F5F5"); canvas.drawRect(50f, yPos, 545f, yPos + 30f, paint)
        paint.color = android.graphics.Color.DKGRAY; paint.textSize = 12f; paint.isFakeBoldText = true
        canvas.drawText("TIME", 60f, yPos + 20f, paint); canvas.drawText("TYPE", 130f, yPos + 20f, paint); canvas.drawText("PRESCRIBED MEAL (DYNAMIC)", 230f, yPos + 20f, paint)
        yPos += 30f

        paint.color = android.graphics.Color.BLACK; paint.isFakeBoldText = false
        for (meal in meals) {
            if (yPos > 780f) { pdfDocument.finishPage(page); page = pdfDocument.startPage(pageInfo); canvas = page.canvas; yPos = 80f }

            // Check for Dynamic Swaps from SharedPreferences!
            val extraFood = sharedPrefs.getString("SCANNED_EXTRA_${todayKey}_${meal.meal_type}", "")
            val finalFood = if (!extraFood.isNullOrEmpty()) extraFood else meal.food

            // Draw Row Line
            paint.color = android.graphics.Color.LTGRAY; canvas.drawLine(50f, yPos, 545f, yPos, paint)

            paint.color = android.graphics.Color.BLACK
            canvas.drawText(meal.time, 60f, yPos + 20f, paint)
            canvas.drawText(meal.meal_type, 130f, yPos + 20f, paint)

            // Truncate long meal names to fit the table
            val safeFood = if (finalFood.length > 45) finalFood.substring(0, 42) + "..." else finalFood
            canvas.drawText("$safeFood (${meal.calories} kcal)", 230f, yPos + 20f, paint)
            yPos += 30f
        }

        // Fitness Schedule Table
        yPos += 30f
        if (yPos > 700f) { pdfDocument.finishPage(page); page = pdfDocument.startPage(pageInfo); canvas = page.canvas; yPos = 80f }

        paint.textSize = 18f; paint.isFakeBoldText = true; canvas.drawText("7-Day Fitness Rotation", 50f, yPos, paint); yPos += 20f
        paint.color = android.graphics.Color.parseColor("#F5F5F5"); canvas.drawRect(50f, yPos, 545f, yPos + 30f, paint)
        paint.color = android.graphics.Color.DKGRAY; paint.textSize = 12f; paint.isFakeBoldText = true
        canvas.drawText("DAY", 60f, yPos + 20f, paint); canvas.drawText("FOCUS", 130f, yPos + 20f, paint); canvas.drawText("EXERCISE & REPS", 300f, yPos + 20f, paint)
        yPos += 30f

        val exercises = listOf(
            Triple("Day 1", "Cardio", "Jumping Jacks (100 Reps)"),
            Triple("Day 2", "Lower Body", "Squats (40 Reps)"),
            Triple("Day 3", "Upper Body", "Push-ups (30 Reps)"),
            Triple("Day 4", "Core", "Russian Twists (50 Reps)"),
            Triple("Day 5", "Upper Body", "Pull-ups (15 Reps)"),
            Triple("Day 6", "Cardio", "Jumping Jacks (100 Reps)"),
            Triple("Day 7", "Full Body", "Squats (50 Reps)")
        )

        paint.color = android.graphics.Color.BLACK; paint.isFakeBoldText = false
        for (ex in exercises) {
            paint.color = android.graphics.Color.LTGRAY; canvas.drawLine(50f, yPos, 545f, yPos, paint); paint.color = android.graphics.Color.BLACK
            canvas.drawText(ex.first, 60f, yPos + 20f, paint)
            canvas.drawText(ex.second, 130f, yPos + 20f, paint)
            canvas.drawText(ex.third, 300f, yPos + 20f, paint)
            yPos += 30f
        }

        pdfDocument.finishPage(page)

        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
            val contentValues = ContentValues().apply { put(MediaStore.MediaColumns.DISPLAY_NAME, "VitaSync_Blueprint_${System.currentTimeMillis()}.pdf"); put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf"); put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS) }
            val uri = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, contentValues)
            uri?.let { context.contentResolver.openOutputStream(it)?.use { outputStream -> pdfDocument.writeTo(outputStream) } }
        } else {
            val file = java.io.File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "VitaSync_Blueprint_${System.currentTimeMillis()}.pdf")
            val outputStream = java.io.FileOutputStream(file); pdfDocument.writeTo(outputStream); outputStream.close()
        }
        pdfDocument.close(); Toast.makeText(context, "Medical Report PDF Exported!", Toast.LENGTH_LONG).show()
    } catch (e: Exception) { Toast.makeText(context, "Error saving PDF: ${e.message}", Toast.LENGTH_SHORT).show() }
}

@Composable
fun MacroSummaryCard(calories: MacroData, protein: MacroData, carbs: MacroData, onClick: () -> Unit = {}) {
    Surface(modifier = Modifier.fillMaxWidth().shadow(15.dp, RoundedCornerShape(24.dp), spotColor = Color(0x1A000000)).clickable { onClick() }, shape = RoundedCornerShape(24.dp), color = Color.White) {
        Column(modifier = Modifier.padding(24.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) { Text("Macro Summary", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = TextPrimary); Text("TAP FOR OVERVIEW", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = BrandOrange, letterSpacing = 1.sp) }
            Spacer(modifier = Modifier.height(24.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text("Calories", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = Color.DarkGray); Row { Text("${calories.current.toInt()}", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = BrandOrange); Text(" / ${calories.target.toInt()} kcal", fontSize = 14.sp, fontWeight = FontWeight.Medium, color = Color.Gray) } }
            Spacer(modifier = Modifier.height(8.dp))
            GradientProgressBar(progress = calories.current / calories.target, brush = Brush.horizontalGradient(listOf(BrandYellow, BrandOrange)))
            Spacer(modifier = Modifier.height(24.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text("Protein", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Color.DarkGray); Row { Text("${protein.current.toInt()}g", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = TextPrimary); Text(" / ${protein.target.toInt()}g", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = Color.Gray) } }
                    Spacer(modifier = Modifier.height(8.dp)); GradientProgressBar(progress = protein.current / protein.target, brush = Brush.horizontalGradient(listOf(BrandOrange, BrandOrange)))
                }
                Column(modifier = Modifier.weight(1f).padding(start = 12.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text("Carbs", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Color.DarkGray); Row { Text("${carbs.current.toInt()}g", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = TextPrimary); Text(" / ${carbs.target.toInt()}g", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = Color.Gray) } }
                    Spacer(modifier = Modifier.height(8.dp)); GradientProgressBar(progress = carbs.current / carbs.target, brush = Brush.horizontalGradient(listOf(BrandYellow, BrandYellow)))
                }
            }
        }
    }
}

@Composable
fun GradientProgressBar(progress: Float, brush: Brush) {
    var animationTriggered by remember { mutableStateOf(false) }
    val safeProgress = progress.coerceIn(0f, 1f)
    val animatedProgress by animateFloatAsState(targetValue = if (animationTriggered) safeProgress else 0f, animationSpec = tween(1000), label = "")
    LaunchedEffect(Unit) { animationTriggered = true }
    Box(modifier = Modifier.fillMaxWidth().height(8.dp).clip(CircleShape).background(Color(0xFFF5F5F5))) { Box(modifier = Modifier.fillMaxHeight().fillMaxWidth(animatedProgress).clip(CircleShape).background(brush)) }
}

@Composable
fun MealCard(meal: NutritionPlanItem, status: MealStatus, timeStr: String, onClick: () -> Unit) {
    val bgColor = when(status) {
        MealStatus.MISSED -> Color(0xFFFFEBEE)
        MealStatus.WARNING -> Color(0xFFFFF3E0)
        MealStatus.COMPLETED -> Color(0xFFE8F5E9)
        MealStatus.PENDING -> when(meal.meal_type.lowercase()) { "breakfast" -> Color(0xFFE8F5E9) "lunch" -> Color(0xFFE0F7FA) else -> Color(0xFFEFEBE9) }
    }
    val textStyle = if (status == MealStatus.MISSED || status == MealStatus.COMPLETED) TextDecoration.LineThrough else TextDecoration.None

    Surface(modifier = Modifier.fillMaxWidth().shadow(6.dp, RoundedCornerShape(20.dp), spotColor = Color(0x1A000000)).clickable { onClick() }, shape = RoundedCornerShape(20.dp), color = Color.White) {
        Row(modifier = Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(modifier = Modifier.size(70.dp).background(bgColor, RoundedCornerShape(16.dp)), contentAlignment = Alignment.Center) {
                if (status == MealStatus.COMPLETED) Icon(Icons.Default.CheckCircle, null, tint = Color(0xFF4CAF50), modifier = Modifier.size(30.dp))
                else if (status == MealStatus.MISSED) Icon(Icons.Default.Cancel, null, tint = Color.Red, modifier = Modifier.size(30.dp))
                else Icon(Icons.Default.Restaurant, null, tint = Color.Gray, modifier = Modifier.size(30.dp))
            }
            Spacer(modifier = Modifier.width(16.dp))
            Column(modifier = Modifier.weight(1f)) {
                if (status == MealStatus.WARNING) Text(timeStr, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color.Red, letterSpacing = 0.5.sp)
                else Text("DEADLINE: ${meal.time}", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = BrandOrange, letterSpacing = 0.5.sp)
                Spacer(modifier = Modifier.height(4.dp))
                Text(meal.food, fontSize = 16.sp, fontWeight = FontWeight.Bold, color = TextPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis, textDecoration = textStyle)
                Spacer(modifier = Modifier.height(2.dp))
                Text(meal.description ?: "", fontSize = 12.sp, color = Color.Gray, maxLines = 2, overflow = TextOverflow.Ellipsis, lineHeight = 16.sp, textDecoration = textStyle)
                Spacer(modifier = Modifier.height(8.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (status == MealStatus.MISSED) Text("LOSS CALORIES", fontSize = 12.sp, color = Color.Red, fontWeight = FontWeight.Bold)
                    else { Icon(Icons.Default.LocalFireDepartment, null, tint = BrandOrange, modifier = Modifier.size(14.dp)); Spacer(modifier = Modifier.width(4.dp)); Text("${meal.calories} kcal", fontSize = 12.sp, color = Color.DarkGray, fontWeight = FontWeight.SemiBold) }
                }
            }
            Icon(Icons.Default.ChevronRight, null, tint = Color.LightGray)
        }
    }
}

@Composable
fun NutritionHeader() {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(Icons.Default.Restaurant, null, tint = BrandOrange, modifier = Modifier.size(28.dp))
        Spacer(modifier = Modifier.width(12.dp))
        Text(text = "Daily Nutrition", fontSize = 26.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
    }
}

@Preview(showBackground = true)
@Composable
fun NutritionPreview() { VitasyncTheme { NutritionScreen(navController = rememberNavController()) } }