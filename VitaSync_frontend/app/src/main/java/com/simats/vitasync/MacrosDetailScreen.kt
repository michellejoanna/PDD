package com.simats.vitasync

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.LocalDining
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import androidx.navigation.compose.rememberNavController
import com.simats.vitasync.ui.theme.BrandOrange
import com.simats.vitasync.ui.theme.BrandYellow
import com.simats.vitasync.ui.theme.TextPrimary
import com.simats.vitasync.ui.theme.VitasyncTheme

@OptIn(ExperimentalMaterial3Api::class)
@Composable
// PHASE 21: Added intake and burned parameters to match Navigation
fun MacrosDetailScreen(navController: NavController, intake: Float, burned: Float) {

    val netCalories = (intake - burned).toInt()

    // We don't have historical macros saved yet, so we will do a rough estimate
    // based on standard diet logic (45% carbs, 35% protein, 20% fats) of the INTAKE.
    val carbsEst = (intake * 0.45f) / 4f // 4 kcal per gram of carb
    val proteinEst = (intake * 0.35f) / 4f // 4 kcal per gram of protein
    val fatsEst = (intake * 0.20f) / 9f // 9 kcal per gram of fat

    // Entrance Animation for the Donut Chart
    var animationPlayed by remember { mutableStateOf(false) }
    val animatedProgress by animateFloatAsState(
        targetValue = if (animationPlayed) 1f else 0f,
        animationSpec = tween(durationMillis = 1500),
        label = "DonutChartAnimation"
    )

    LaunchedEffect(Unit) { animationPlayed = true }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Daily Breakdown", fontWeight = FontWeight.Bold) },
                navigationIcon = { IconButton(onClick = { navController.popBackStack() }) { Icon(Icons.Default.ArrowBack, "Back") } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color(0xFFFAFAFA))
            )
        },
        containerColor = Color(0xFFFAFAFA)
    ) { padding ->
        Column(modifier = Modifier.fillMaxSize().padding(padding).padding(horizontal = 24.dp), horizontalAlignment = Alignment.CenterHorizontally) {

            Spacer(modifier = Modifier.height(16.dp))

            // NEW: THE EQUATION BANNER (Explains the Math!)
            Surface(
                modifier = Modifier.fillMaxWidth().shadow(8.dp, RoundedCornerShape(16.dp), spotColor = Color.LightGray),
                shape = RoundedCornerShape(16.dp), color = Color.White
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("DAILY FORMULA", fontSize = 10.sp, fontWeight = FontWeight.Black, color = Color.Gray, letterSpacing = 1.sp)
                    Spacer(modifier = Modifier.height(12.dp))
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        MathItem("🍔 Eaten", "${intake.toInt()}", BrandOrange)
                        Text("-", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = Color.LightGray)
                        MathItem("🔥 Burned", "${burned.toInt()}", Color(0xFF4CAF50))
                        Text("=", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = Color.LightGray)
                        MathItem("⚖️ Net", "$netCalories", TextPrimary)
                    }
                }
            }

            Spacer(modifier = Modifier.height(40.dp))

            // THE CANVAS DONUT CHART
            Box(modifier = Modifier.size(260.dp), contentAlignment = Alignment.Center) {
                Canvas(modifier = Modifier.size(260.dp)) {
                    val strokeWidth = 50f

                    // Background Track
                    drawArc(color = Color(0xFFEEEEEE), startAngle = 0f, sweepAngle = 360f, useCenter = false, style = Stroke(width = strokeWidth, cap = StrokeCap.Round))

                    if (intake > 0) {
                        // Carbs (Yellow - 45%)
                        drawArc(color = BrandYellow, startAngle = -90f, sweepAngle = (360f * 0.45f) * animatedProgress, useCenter = false, style = Stroke(width = strokeWidth, cap = StrokeCap.Round))

                        // Protein (Orange - 35%)
                        drawArc(color = BrandOrange, startAngle = -90f + (360f * 0.45f), sweepAngle = (360f * 0.35f) * animatedProgress, useCenter = false, style = Stroke(width = strokeWidth, cap = StrokeCap.Round))

                        // Fats (Red - 20%)
                        drawArc(color = Color(0xFFE53935), startAngle = -90f + (360f * 0.80f), sweepAngle = (360f * 0.20f) * animatedProgress, useCenter = false, style = Stroke(width = strokeWidth, cap = StrokeCap.Round))
                    }
                }

                // Center Text (Total Intake inside the Donut)
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("TOTAL EATEN", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color.Gray, letterSpacing = 1.sp)
                    Text("${intake.toInt()}", fontSize = 42.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
                    Text("kcal", fontSize = 16.sp, color = Color.Gray)
                }
            }

            Spacer(modifier = Modifier.height(40.dp))

            // Details Cards (Macros)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                MacroCard(title = "Carbs", value = "${carbsEst.toInt()}g", color = BrandYellow, modifier = Modifier.weight(1f))
                Spacer(modifier = Modifier.width(12.dp))
                MacroCard(title = "Protein", value = "${proteinEst.toInt()}g", color = BrandOrange, modifier = Modifier.weight(1f))
                Spacer(modifier = Modifier.width(12.dp))
                MacroCard(title = "Fats", value = "${fatsEst.toInt()}g", color = Color(0xFFE53935), modifier = Modifier.weight(1f))
            }
        }
    }
}

// NEW: Helper for the Math Banner
@Composable
fun MathItem(title: String, value: String, color: Color) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(title, fontSize = 12.sp, color = Color.Gray, fontWeight = FontWeight.SemiBold)
        Spacer(modifier = Modifier.height(4.dp))
        Text(value, fontSize = 18.sp, fontWeight = FontWeight.Bold, color = color)
    }
}

@Composable
fun MacroCard(title: String, value: String, color: Color, modifier: Modifier = Modifier) {
    Surface(modifier = modifier.shadow(8.dp, RoundedCornerShape(16.dp), spotColor = Color(0x1A000000)), shape = RoundedCornerShape(16.dp), color = Color.White) {
        Column(modifier = Modifier.padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Box(modifier = Modifier.size(12.dp).background(color, CircleShape))
            Spacer(modifier = Modifier.height(8.dp))
            Text(value, fontSize = 18.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
            Text(title, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Color.Gray)
        }
    }
}

// NEW: Preview Function Included!
@Preview(showBackground = true)
@Composable
fun MacrosDetailPreview() {
    VitasyncTheme {
        // Dummy data for preview: 1890 intake, 150 burned
        MacrosDetailScreen(navController = rememberNavController(), intake = 1890f, burned = 150f)
    }
}