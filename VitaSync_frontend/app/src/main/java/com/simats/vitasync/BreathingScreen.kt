package com.simats.vitasync

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import kotlinx.coroutines.delay

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BreathingScreen(navController: NavController) {
    val context = LocalContext.current

    // Safely get vibrator depending on Android version
    val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val vibratorManager = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
        vibratorManager.defaultVibrator
    } else {
        @Suppress("DEPRECATION")
        context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
    }

    var isSessionActive by remember { mutableStateOf(false) }
    var timeRemaining by remember { mutableStateOf(105) } // 1:45 standard
    var phase by remember { mutableStateOf("Ready to begin") }

    // Core Breathing Animation (5s Inhale, 5s Exhale Clinical Rhythm)
    val infiniteTransition = rememberInfiniteTransition(label = "breathing")
    val circleScale by infiniteTransition.animateFloat(
        initialValue = 0.8f,
        targetValue = if (isSessionActive) 1.8f else 0.8f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 5000, easing = EaseInOutSine),
            repeatMode = RepeatMode.Reverse
        ), label = "scale"
    )

    // Animate text opacity for smooth transitions
    val textAlpha by animateFloatAsState(
        targetValue = if (isSessionActive) 1f else 0.7f,
        animationSpec = tween(1000), label = "alpha"
    )

    // Helper function for backward-compatible vibrations
    fun triggerVibration(durationMs: Long) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createOneShot(durationMs, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(durationMs)
            }
        } catch (_: Exception) {
            // Ignore if vibration fails
        }
    }

    LaunchedEffect(isSessionActive) {
        if (isSessionActive) {
            while (timeRemaining > 0) {
                // Cycle: Inhale (5s)
                phase = "Breathe In..."
                triggerVibration(50)
                delay(5000)

                // Cycle: Exhale (5s)
                phase = "Breathe Out..."
                triggerVibration(100)
                delay(5000)
            }
            isSessionActive = false
            phase = "Session Complete"
        }
    }

    // Timer Countdown
    LaunchedEffect(isSessionActive) {
        if (isSessionActive) {
            while (timeRemaining > 0) {
                delay(1000)
                timeRemaining--
            }
            isSessionActive = false
            phase = "Session Complete"
        }
    }

    val minutes = timeRemaining / 60
    val seconds = timeRemaining % 60
    val timeString = String.format("%02d:%02d", minutes, seconds)

    // Soft, calming background gradient
    val bgGradient = Brush.verticalGradient(
        colors = listOf(Color(0xFFFFFFFF), Color(0xFFFFF3E0))
    )

    Scaffold(
        topBar = {
            TopAppBar(
                title = { },
                navigationIcon = {
                    IconButton(onClick = { navController.popBackStack() }) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back", tint = Color(0xFF263238))
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent)
            )
        },
        containerColor = Color.Transparent,
        modifier = Modifier.background(bgGradient)
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.SpaceBetween
        ) {

            // Top Section
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(top = 24.dp)) {
                Text("Mindful Breathing", fontSize = 28.sp, fontWeight = FontWeight.ExtraBold, color = Color(0xFF263238))
                Spacer(modifier = Modifier.height(8.dp))
                Text(phase, fontSize = 18.sp, fontWeight = FontWeight.Medium, color = Color(0xFFF57C00), modifier = Modifier.alpha(textAlpha))
            }

            // Center Lotus Animation Section
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(350.dp),
                contentAlignment = Alignment.Center
            ) {
                // Outer Ripple
                Box(
                    modifier = Modifier
                        .size(180.dp)
                        .scale(circleScale * 1.2f)
                        .clip(CircleShape)
                        .background(Color(0xFFF57C00).copy(alpha = 0.1f))
                )
                // Middle Ripple
                Box(
                    modifier = Modifier
                        .size(160.dp)
                        .scale(circleScale * 1.05f)
                        .clip(CircleShape)
                        .background(Color(0xFFF57C00).copy(alpha = 0.25f))
                )
                // Inner Glowing Core
                Box(
                    modifier = Modifier
                        .size(140.dp)
                        .scale(circleScale * 0.9f)
                        .shadow(20.dp, CircleShape, spotColor = Color(0xFFF57C00), ambientColor = Color(0xFFF57C00))
                        .clip(CircleShape)
                        .background(Brush.radialGradient(listOf(Color(0xFFFFB74D), Color(0xFFF57C00))))
                )
            }

            // Bottom Section (Timer & Controls)
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.padding(bottom = 48.dp)
            ) {
                Surface(
                    color = Color.White.copy(alpha = 0.8f),
                    shape = RoundedCornerShape(24.dp),
                    modifier = Modifier.shadow(8.dp, RoundedCornerShape(24.dp), spotColor = Color(0x1A000000))
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(horizontal = 32.dp, vertical = 16.dp)) {
                        Text("REMAINING", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color.Gray, letterSpacing = 2.sp)
                        Text(timeString, fontSize = 42.sp, fontWeight = FontWeight.Light, color = Color(0xFF263238))
                    }
                }

                Spacer(modifier = Modifier.height(40.dp))

                Button(
                    onClick = {
                        if (isSessionActive) {
                            isSessionActive = false
                            timeRemaining = 105
                            phase = "Ready to begin"
                        } else {
                            isSessionActive = true
                        }
                    },
                    modifier = Modifier
                        .fillMaxWidth(0.75f)
                        .height(60.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isSessionActive) Color.Transparent else Color(0xFFF57C00)
                    ),
                    border = if (isSessionActive) androidx.compose.foundation.BorderStroke(2.dp, Color(0xFFF57C00)) else null,
                    shape = RoundedCornerShape(30.dp),
                    elevation = if (isSessionActive) null else ButtonDefaults.buttonElevation(defaultElevation = 8.dp)
                ) {
                    Text(
                        text = if (isSessionActive) "END SESSION" else "START SESSION",
                        color = if (isSessionActive) Color(0xFFF57C00) else Color.White,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = 1.sp
                    )
                }
            }
        }
    }
}