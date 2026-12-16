package com.simats.vitasync

import android.content.Context
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.LocalFireDepartment
import androidx.compose.material.icons.filled.Map
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import com.simats.vitasync.ui.theme.BrandOrange
import com.simats.vitasync.ui.theme.BrandYellow
import com.simats.vitasync.ui.theme.TextPrimary
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StepsDetailScreen(navController: NavController) {
    val context = LocalContext.current
    val sharedPreferences = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)

    // Read live steps from today (since Hardware sensor updates locally)
    val todayKey = SimpleDateFormat("yyyyMMdd", Locale.getDefault()).format(Date())
    val todayLiveSteps = sharedPreferences.getInt("SAVED_STEPS_${sharedPreferences.getInt("USER_ID", -1)}_$todayKey", 0)

    val targetSteps = 10000f
    val progress = (todayLiveSteps / targetSteps).coerceIn(0f, 1f)

    // Math conversions (Avg stride ~0.762m, Avg burn ~0.04 kcal/step)
    val distanceKm = String.format("%.2f", todayLiveSteps * 0.000762)
    val caloriesBurned = (todayLiveSteps * 0.04).toInt()

    var animationPlayed by remember { mutableStateOf(false) }
    val animatedProgress by animateFloatAsState(
        targetValue = if (animationPlayed) progress else 0f,
        animationSpec = tween(durationMillis = 1500),
        label = "GaugeAnimation"
    )

    LaunchedEffect(Unit) { animationPlayed = true }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Today's Movement", fontWeight = FontWeight.Bold) },
                navigationIcon = { IconButton(onClick = { navController.popBackStack() }) { Icon(Icons.Default.ArrowBack, "Back") } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color(0xFFFAFAFA))
            )
        },
        containerColor = Color(0xFFFAFAFA)
    ) { padding ->
        Column(
            modifier = Modifier.fillMaxSize().padding(padding).padding(horizontal = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Spacer(modifier = Modifier.height(24.dp))

            // THE PREMIUM CIRCULAR SPEEDOMETER
            Box(modifier = Modifier.size(280.dp), contentAlignment = Alignment.Center) {
                Canvas(modifier = Modifier.fillMaxSize()) {
                    val strokeWidth = 60f

                    // Background Track
                    drawArc(
                        color = Color(0xFFEEEEEE),
                        startAngle = 140f,
                        sweepAngle = 260f,
                        useCenter = false,
                        style = Stroke(width = strokeWidth, cap = StrokeCap.Round)
                    )

                    // Glowing Progress Arc
                    drawArc(
                        brush = Brush.sweepGradient(listOf(BrandYellow, BrandOrange, Color(0xFFE53935))),
                        startAngle = 140f,
                        sweepAngle = 260f * animatedProgress,
                        useCenter = false,
                        style = Stroke(width = strokeWidth, cap = StrokeCap.Round)
                    )
                }

                // Center Data
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("DAILY STEPS", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color.Gray, letterSpacing = 1.sp)
                    Text("$todayLiveSteps", fontSize = 56.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
                    Text("/ 10,000", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = Color.Gray)
                }
            }

            Spacer(modifier = Modifier.height(48.dp))

            // Premium Stat Cards Grid
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                // Distance Card
                Surface(
                    modifier = Modifier.weight(1f).shadow(8.dp, RoundedCornerShape(20.dp), spotColor = Color(0x1A000000)),
                    shape = RoundedCornerShape(20.dp), color = Color.White
                ) {
                    Column(modifier = Modifier.padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Box(modifier = Modifier.size(48.dp).background(Color(0xFFE3F2FD), CircleShape), contentAlignment = Alignment.Center) {
                            Icon(Icons.Default.Map, contentDescription = null, tint = Color(0xFF1E88E5))
                        }
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(distanceKm, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
                        Text("Kilometers", fontSize = 12.sp, color = Color.Gray, fontWeight = FontWeight.Bold)
                    }
                }

                Spacer(modifier = Modifier.width(16.dp))

                // Calories Card
                Surface(
                    modifier = Modifier.weight(1f).shadow(8.dp, RoundedCornerShape(20.dp), spotColor = Color(0x1A000000)),
                    shape = RoundedCornerShape(20.dp), color = Color.White
                ) {
                    Column(modifier = Modifier.padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Box(modifier = Modifier.size(48.dp).background(Color(0xFFFFEBEE), CircleShape), contentAlignment = Alignment.Center) {
                            Icon(Icons.Default.LocalFireDepartment, contentDescription = null, tint = Color(0xFFE53935))
                        }
                        Spacer(modifier = Modifier.height(12.dp))
                        Text("$caloriesBurned", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
                        Text("Kcal Burned", fontSize = 12.sp, color = Color.Gray, fontWeight = FontWeight.Bold)
                    }
                }
            }

            Spacer(modifier = Modifier.height(32.dp))

            // Dynamic Motivational Footer
            val remaining = 10000 - todayLiveSteps
            Surface(modifier = Modifier.fillMaxWidth(), color = if(remaining > 0) Color(0xFFFFF3E0) else Color(0xFFE8F5E9), shape = RoundedCornerShape(12.dp)) {
                val msg = if (remaining > 0) "💡 Keep it up! You are $remaining steps away from your goal." else "🌟 Fantastic! You crushed your 10,000 step goal today!"
                val txtCol = if (remaining > 0) BrandOrange else Color(0xFF4CAF50)
                Text(msg, color = txtCol, fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(16.dp))
            }
        }
    }
}