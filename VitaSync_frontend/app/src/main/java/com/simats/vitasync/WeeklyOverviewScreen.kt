package com.simats.vitasync

import android.content.Context
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.DirectionsRun
import androidx.compose.material.icons.filled.DirectionsWalk
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import com.simats.vitasync.ui.theme.BrandOrange
import com.simats.vitasync.ui.theme.TextPrimary
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WeeklyOverviewScreen(navController: NavController) {
    val context = LocalContext.current
    val sharedPrefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)

    // Pulling strictly TODAY'S data from SharedPreferences
    val todayKey = SimpleDateFormat("yyyyMMdd", Locale.getDefault()).format(Date())

    // Workout Data
    val activeSeconds = sharedPrefs.getInt("ACTIVE_SECONDS_$todayKey", 0)
    val workoutMins = activeSeconds / 60
    val workoutBurn = workoutMins * 8 // 8 kcal per min of pure active workout

    // Steps Data
    val currentSteps = sharedPrefs.getInt("SAVED_STEPS_${sharedPrefs.getInt("USER_ID", -1)}_$todayKey", 0)
    val stepsBurn = (currentSteps * 0.04).toInt()

    val totalBurned = workoutBurn + stepsBurn

    var animationPlayed by remember { mutableStateOf(false) }
    val animatedProgress by animateFloatAsState(
        targetValue = if (animationPlayed) 1f else 0f,
        animationSpec = tween(durationMillis = 1500),
        label = "ProgressAnimation"
    )

    LaunchedEffect(Unit) { animationPlayed = true }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Activity Output", fontWeight = FontWeight.Bold) },
                navigationIcon = { IconButton(onClick = { navController.popBackStack() }) { Icon(Icons.Default.ArrowBack, "Back") } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color(0xFFFAFAFA))
            )
        },
        containerColor = Color(0xFFFAFAFA)
    ) { padding ->
        Column(modifier = Modifier.fillMaxSize().padding(padding).padding(24.dp)) {

            Text("CALORIES BURNED", fontSize = 28.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
            Spacer(modifier = Modifier.height(8.dp))
            Text("Here is a detailed breakdown of the calories you have actively burned today.", color = Color.Gray, fontSize = 14.sp)

            Spacer(modifier = Modifier.height(40.dp))

            // The Hero Total Card
            Surface(
                modifier = Modifier.fillMaxWidth().shadow(12.dp, RoundedCornerShape(24.dp), spotColor = BrandOrange),
                shape = RoundedCornerShape(24.dp),
                color = BrandOrange
            ) {
                Column(
                    modifier = Modifier.padding(32.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text("TOTAL ACTIVE BURN", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color.White.copy(alpha = 0.8f), letterSpacing = 2.sp)
                    Spacer(modifier = Modifier.height(8.dp))
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text("$totalBurned", fontSize = 64.sp, fontWeight = FontWeight.Black, color = Color.White)
                        Text(" kcal", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = Color.White.copy(alpha = 0.9f), modifier = Modifier.padding(bottom = 12.dp, start = 4.dp))
                    }
                }
            }

            Spacer(modifier = Modifier.height(40.dp))
            Text("Output Breakdown", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
            Spacer(modifier = Modifier.height(24.dp))

            // Workout Breakdown Row
            BreakdownRow(
                title = "Live Workouts",
                value = "$workoutBurn kcal",
                icon = Icons.Default.DirectionsRun,
                iconBg = Color(0xFFFFEBEE),
                iconTint = Color(0xFFE53935),
                progressColor = Color(0xFFE53935),
                progress = if (totalBurned > 0) (workoutBurn.toFloat() / totalBurned.toFloat()) * animatedProgress else 0f
            )

            Spacer(modifier = Modifier.height(24.dp))

            // Pedometer Breakdown Row
            BreakdownRow(
                title = "Daily Walking",
                value = "$stepsBurn kcal",
                icon = Icons.Default.DirectionsWalk,
                iconBg = Color(0xFFE8F5E9),
                iconTint = Color(0xFF4CAF50),
                progressColor = Color(0xFF4CAF50),
                progress = if (totalBurned > 0) (stepsBurn.toFloat() / totalBurned.toFloat()) * animatedProgress else 0f
            )
        }
    }
}

@Composable
fun BreakdownRow(title: String, value: String, icon: androidx.compose.ui.graphics.vector.ImageVector, iconBg: Color, iconTint: Color, progressColor: Color, progress: Float) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
        Box(modifier = Modifier.size(48.dp).background(iconBg, RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) {
            Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(24.dp))
        }
        Spacer(modifier = Modifier.width(16.dp))
        Column(modifier = Modifier.weight(1f)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(title, fontSize = 16.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                Text(value, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
            }
            Spacer(modifier = Modifier.height(8.dp))
            // Animated Progress Bar
            Box(modifier = Modifier.fillMaxWidth().height(8.dp).background(Color(0xFFEEEEEE), CircleShape)) {
                Box(modifier = Modifier.fillMaxWidth(progress).height(8.dp).clip(CircleShape).background(progressColor))
            }
        }
    }
}