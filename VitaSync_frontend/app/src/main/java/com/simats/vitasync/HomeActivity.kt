package com.simats.vitasync

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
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
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.navigation.NavController
import com.simats.vitasync.apidata.HomeDataResponse
import com.simats.vitasync.nav.MainScreenNavigation
import com.simats.vitasync.service.RetrofitClient
import com.simats.vitasync.ui.theme.BrandOrange
import com.simats.vitasync.ui.theme.BrandYellow
import com.simats.vitasync.ui.theme.TextPrimary
import com.simats.vitasync.ui.theme.VitasyncTheme
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class HomeActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            VitasyncTheme {
                MainScreenNavigation()
            }
        }
    }
}

// Shimmer Animation Modifier
fun Modifier.shimmerEffect(): Modifier = composed {
    var size by remember { mutableStateOf(IntSize.Zero) }
    val transition = rememberInfiniteTransition(label = "")
    val startOffsetX by transition.animateFloat(
        initialValue = -2 * size.width.toFloat(),
        targetValue = 2 * size.width.toFloat(),
        animationSpec = infiniteRepeatable(animation = tween(1000)),
        label = ""
    )
    background(
        brush = Brush.linearGradient(
            colors = listOf(Color(0xFFEBEBEB), Color(0xFFF4F4F4), Color(0xFFEBEBEB)),
            start = Offset(startOffsetX, 0f),
            end = Offset(startOffsetX + size.width.toFloat(), size.height.toFloat())
        )
    ).onGloballyPositioned { size = it.size }
}

@Composable
fun HomeDashboardScreen(navController: NavController) {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()
    val sharedPreferences = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)
    val userId = sharedPreferences.getInt("USER_ID", -1)

    // TIME MACHINE: Fetch dev_offset
    val devOffset = sharedPreferences.getInt("DEV_TIME_OFFSET", 0)

    // Manual Refresh State (Replaced problematic PullToRefresh)
    var isRefreshing by remember { mutableStateOf(false) }

    // PHASE 38 CRASH FIX: Explicitly typed nullable state perfectly resolves the Assignment Type Mismatch
    var isLoading by remember { mutableStateOf(true) }
    var homeData: HomeDataResponse? by remember { mutableStateOf(null) }

    // --- PHASE 19: HARDWARE PEDOMETER LOGIC ---
    val calForKeys = java.util.Calendar.getInstance()
    calForKeys.add(java.util.Calendar.DAY_OF_YEAR, devOffset)
    val todayKey = SimpleDateFormat("yyyyMMdd", Locale.getDefault()).format(calForKeys.time)

    var currentSteps by remember { mutableStateOf(sharedPreferences.getInt("SAVED_STEPS_${userId}_$todayKey", 0)) }

    val sensorManager = remember { context.getSystemService(Context.SENSOR_SERVICE) as SensorManager }
    val stepSensor = remember { sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) }

    // Permissions (Notifications + Activity Recognition for Pedometer)
    val multiPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions(),
        onResult = { permissions ->
            val activityGranted = permissions[Manifest.permission.ACTIVITY_RECOGNITION] == true
            if (!activityGranted) Toast.makeText(context, "Step counter requires physical activity permission.", Toast.LENGTH_SHORT).show()
        }
    )

    // Sensor Listener
    DisposableEffect(Unit) {
        val listener = object : SensorEventListener {
            override fun onSensorChanged(event: SensorEvent?) {
                event?.let {
                    val hardwareSteps = it.values[0]
                    // Steps are stored per account, so two people on one phone never share a count.
                    val baselineKey = "BASELINE_STEPS_${userId}_$todayKey"
                    var baseline = sharedPreferences.getFloat(baselineKey, -1f)
                    // TYPE_STEP_COUNTER restarts at 0 after a reboot: rebase so today's count keeps growing.
                    if (baseline == -1f || hardwareSteps < baseline) {
                        baseline = hardwareSteps - currentSteps
                        sharedPreferences.edit().putFloat(baselineKey, baseline).apply()
                    }
                    val todaySteps = (hardwareSteps - baseline).toInt()
                    if (todaySteps > currentSteps) {
                        currentSteps = todaySteps
                        sharedPreferences.edit().putInt("SAVED_STEPS_${userId}_$todayKey", currentSteps).apply()
                    }
                }
            }
            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
        }

        if (ContextCompat.checkSelfPermission(context, Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED) {
            stepSensor?.let { sensorManager.registerListener(listener, it, SensorManager.SENSOR_DELAY_UI) }
        }

        onDispose { sensorManager.unregisterListener(listener) }
    }

    fun loadHomeData() {
        isRefreshing = true
        coroutineScope.launch {
            if (userId != -1) {
                try {
                    // FIX: Passed devOffset to the API call
                    val response = RetrofitClient.api.getHomeData(userId, devOffset)
                    if (response.isSuccessful) {
                        val resBody = response.body()
                        if (resBody != null) {
                            homeData = resBody
                        }
                    }
                } catch (e: Exception) {
                    Toast.makeText(context, "Network Error", Toast.LENGTH_SHORT).show()
                } finally {
                    isLoading = false
                    isRefreshing = false
                }
            } else {
                isLoading = false
                isRefreshing = false
            }
        }
    }

    LaunchedEffect(navController.currentBackStackEntry) {
        val permsToRequest = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            permsToRequest.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && ContextCompat.checkSelfPermission(context, Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED) {
            permsToRequest.add(Manifest.permission.ACTIVITY_RECOGNITION)
        }
        if (permsToRequest.isNotEmpty()) {
            multiPermissionLauncher.launch(permsToRequest.toTypedArray())
        }
        loadHomeData()
    }

    // User Weight logic (default 70kg -> ~0.04 multiplier)
    val userWeightStr = sharedPreferences.getString("WEIGHT", "70") ?: "70"
    val userWeight = userWeightStr.replace(Regex("[^0-9.]"), "").toFloatOrNull() ?: 70f
    val stepMultiplier = when {
        userWeight < 65f -> 0.035
        userWeight > 85f -> 0.05
        else -> 0.04
    }

    // PHASE 38 IRONCLAD SHIELD: Catch any Throwable
    val foodIntakeCals = try { homeData?.calories?.toIntOrNull() ?: 0 } catch (e: Throwable) { 0 }
    val healthScore = try { homeData?.health_score ?: 0 } catch (e: Throwable) { 0 }

    // PHASE 38 FIX: Local Fallback Engine!
    val apiStatus = try { homeData?.health_status } catch (e: Throwable) { null }
    val healthStatus = if (apiStatus != null && apiStatus != "Calculating...") {
        apiStatus
    } else {
        when {
            healthScore >= 80 -> "BMI Optimal"
            healthScore in 60..79 -> "Fair Health"
            healthScore > 0 -> "Needs Attention"
            else -> "Calculating..."
        }
    }

    val homeSeconds = sharedPreferences.getInt("HOME_ACTIVE_SECONDS_$todayKey", 0)
    val goalSeconds = sharedPreferences.getInt("ACTIVE_SECONDS_$todayKey", 0)
    val activeSeconds = maxOf(homeSeconds, goalSeconds)

    val workoutBurnCals = ((activeSeconds / 60.0) * 8.0).toInt()
    val stepBurnCals = (currentSteps * stepMultiplier).toInt()

    val totalBurned = workoutBurnCals + stepBurnCals
    val netCalories = foodIntakeCals - totalBurned

    val calYesterday = java.util.Calendar.getInstance()
    calYesterday.add(java.util.Calendar.DAY_OF_YEAR, devOffset - 1)
    val yesterdayKey = SimpleDateFormat("yyyyMMdd", Locale.getDefault()).format(calYesterday.time)
    val yesterdaySeconds = sharedPreferences.getInt("HOME_ACTIVE_SECONDS_$yesterdayKey", 0)

    val yesterdayMins = yesterdaySeconds / 60
    val workoutMins = activeSeconds / 60
    val diffMins = workoutMins - yesterdayMins

    val trendText: String
    val trendColor: Color

    if (yesterdayMins == 0 && workoutMins == 0) {
        trendText = "Day 1"
        trendColor = Color.Gray
    } else if (yesterdayMins == 0 && workoutMins > 0) {
        trendText = "+100%"
        trendColor = Color(0xFF4CAF50)
    } else {
        val pctMins = (diffMins.toFloat() / yesterdayMins) * 100
        trendText = if (pctMins > 0) "+${pctMins.toInt()}%" else "${pctMins.toInt()}%"
        trendColor = if (pctMins > 0) Color(0xFF4CAF50) else if (pctMins < 0) Color(0xFFE53935) else Color.Gray
    }

    Box(modifier = Modifier.fillMaxSize()) {
        Column(modifier = Modifier.fillMaxSize()) {

            // TIME TRAVEL BADGE
            if (devOffset != 0) {
                val daysText = if (devOffset > 0) "+$devOffset" else "$devOffset"
                Text(
                    text = "🚀 TIME TRAVEL ACTIVE: $daysText DAY",
                    modifier = Modifier.fillMaxWidth().background(Color(0xFFD32F2F)).padding(vertical = 4.dp),
                    color = Color.White,
                    textAlign = TextAlign.Center,
                    fontWeight = FontWeight.Black,
                    fontSize = 12.sp,
                    letterSpacing = 1.sp
                )
            }

            LazyColumn(
                modifier = Modifier.fillMaxSize().padding(horizontal = 24.dp),
                contentPadding = PaddingValues(top = 24.dp, bottom = 100.dp)
            ) {
                item { HeaderSection(navController, isRefreshing, onRefreshClick = { loadHomeData() }) }
                item { Spacer(modifier = Modifier.height(32.dp)) }

                item { AICoachEntryPointCard(onClick = { navController.navigate("ai_coach") }) }
                item { Spacer(modifier = Modifier.height(24.dp)) }

                item { HealthScoreCard(isLoading || isRefreshing, healthScore, healthStatus) }
                item { Spacer(modifier = Modifier.height(32.dp)) }

                item { Text("Daily Analytics", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = TextPrimary) }
                item { Spacer(modifier = Modifier.height(16.dp)) }

                item {
                    NetCalorieCard(
                        netCalories = netCalories,
                        totalBurned = totalBurned,
                        isLoading = isLoading || isRefreshing,
                        onClick = {
                            // PHASE 39 CRASH FIX: Use Query Parameters for bulletproof navigation!
                            try {
                                navController.navigate("macros_detail?intake=${foodIntakeCals.toInt()}&burned=${totalBurned.toInt()}")
                            } catch (e: Exception) {
                                e.printStackTrace()
                            }
                        }
                    )
                }
                item { Spacer(modifier = Modifier.height(16.dp)) }

                item {
                    OverviewCard("ACTIVE BURN", "$totalBurned", "kcal", trendText, trendColor, Icons.Default.LocalFireDepartment, Color(0xFFFFEBEE), Color(0xFFE53935), isLoading || isRefreshing) {
                        try {
                            navController.navigate("weekly_overview")
                        } catch (e: Exception) {
                            e.printStackTrace()
                        }
                    }
                }
                item { Spacer(modifier = Modifier.height(16.dp)) }

                item {
                    OverviewCard("DAILY STEPS", "$currentSteps", "steps", "Live", Color(0xFF4CAF50), Icons.Default.DirectionsWalk, Color(0xFFE8F5E9), Color(0xFF4CAF50), isLoading || isRefreshing) {
                        navController.navigate("steps_detail")
                    }
                }
            }
        }

    }
}

@Composable
fun HeaderSection(navController: NavController, isRefreshing: Boolean, onRefreshClick: () -> Unit) {
    val context = LocalContext.current
    val sharedPreferences = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)
    val userName = sharedPreferences.getString("USER_NAME", "User") ?: "User"

    val currentHour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY)
    val greeting = when (currentHour) {
        in 5..11 -> "Early Bird"
        in 12..16 -> "Active Afternoon"
        in 17..20 -> "Charming Eve"
        else -> "Sweet Night"
    }

    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Column {
            Text(text = "VitaSync", fontSize = 14.sp, color = Color.Gray)
            Text(text = "$greeting, $userName", fontSize = 24.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onRefreshClick, modifier = Modifier.size(40.dp)) {
                if (isRefreshing) {
                    CircularProgressIndicator(modifier = Modifier.size(20.dp), color = BrandOrange, strokeWidth = 2.dp)
                } else {
                    Icon(Icons.Default.Refresh, contentDescription = "Refresh", tint = BrandOrange, modifier = Modifier.size(24.dp))
                }
            }
            IconButton(onClick = { navController.navigate("settings") }, modifier = Modifier.size(48.dp)) {
                Icon(Icons.Default.Settings, contentDescription = "Settings", tint = Color.DarkGray, modifier = Modifier.size(28.dp))
            }
        }
    }
}

@Composable
fun AICoachEntryPointCard(onClick: () -> Unit) {
    Surface(
        modifier = Modifier.fillMaxWidth().shadow(12.dp, RoundedCornerShape(20.dp), spotColor = BrandOrange).clickable { onClick() },
        shape = RoundedCornerShape(20.dp), color = Color.White
    ) {
        Box(modifier = Modifier.fillMaxWidth().background(Brush.horizontalGradient(listOf(Color(0xFFFFF3E0), Color.White)))) {
            Row(modifier = Modifier.padding(20.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(modifier = Modifier.size(48.dp).background(BrandOrange, CircleShape), contentAlignment = Alignment.Center) {
                    Icon(Icons.Default.AutoAwesome, contentDescription = "AI", tint = Color.White, modifier = Modifier.size(24.dp))
                }
                Spacer(modifier = Modifier.width(16.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text("Ask VitaSync AI", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                    Text("Get instant regional diet & workout tips", fontSize = 12.sp, color = Color.Gray)
                }
                Icon(Icons.Default.ChevronRight, contentDescription = "Go", tint = BrandOrange)
            }
        }
    }
}

@Composable
fun HealthScoreCard(isLoading: Boolean, score: Int, healthStatus: String) {
    Surface(
        modifier = Modifier.fillMaxWidth().shadow(15.dp, RoundedCornerShape(24.dp), spotColor = Color.LightGray),
        shape = RoundedCornerShape(24.dp), color = Color.White
    ) {
        Row(modifier = Modifier.padding(24.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Column(modifier = Modifier.weight(1f)) {
                Text("SAFE HEALTH SCORE", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color.Gray, letterSpacing = 1.sp)
                Spacer(modifier = Modifier.height(8.dp))
                if (isLoading) {
                    Box(modifier = Modifier.height(40.dp).width(80.dp).clip(RoundedCornerShape(8.dp)).shimmerEffect())
                } else {
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text("$score", fontSize = 42.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
                        Text("/100", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = Color.Gray, modifier = Modifier.padding(bottom = 6.dp))
                    }
                }
                Spacer(modifier = Modifier.height(12.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.CheckCircle, contentDescription = null, tint = Color(0xFF4CAF50), modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Status: $healthStatus", fontSize = 12.sp, color = Color.DarkGray)
                }
            }

            Box(modifier = Modifier.size(90.dp), contentAlignment = Alignment.Center) {
                if (isLoading) {
                    Box(modifier = Modifier.size(90.dp).clip(CircleShape).shimmerEffect())
                } else {
                    val progress = score / 100f
                    Canvas(modifier = Modifier.size(90.dp)) {
                        drawArc(color = Color(0xFFF5F5F5), startAngle = 0f, sweepAngle = 360f, useCenter = false, style = Stroke(width = 24f, cap = StrokeCap.Round))
                        drawArc(brush = Brush.sweepGradient(listOf(BrandYellow, BrandOrange, BrandYellow)), startAngle = -90f, sweepAngle = 360f * progress, useCenter = false, style = Stroke(width = 24f, cap = StrokeCap.Round))
                    }
                    Text("$score%", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = BrandOrange)
                }
            }
        }
    }
}

@Composable
fun NetCalorieCard(netCalories: Int, totalBurned: Int, isLoading: Boolean, onClick: () -> Unit) {
    val isDeficit = netCalories < 0
    val cardColor = if (isDeficit) Color(0xFFFFF0F0) else Color.White
    val iconBg = if (isDeficit) Color(0xFFFFEBEE) else Color(0xFFFFF3E0)
    val iconTint = if (isDeficit) Color(0xFFD32F2F) else BrandOrange

    Surface(
        modifier = Modifier.fillMaxWidth().shadow(8.dp, RoundedCornerShape(20.dp), spotColor = Color(0x1A000000)).clickable { onClick() },
        shape = RoundedCornerShape(20.dp), color = cardColor
    ) {
        Column(modifier = Modifier.padding(20.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Box(modifier = Modifier.size(48.dp).background(iconBg, RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) {
                    Icon(if (isDeficit) Icons.Default.LocalFireDepartment else Icons.Default.RestaurantMenu, contentDescription = null, tint = iconTint, modifier = Modifier.size(24.dp))
                }
                if (isLoading) {
                    Box(modifier = Modifier.width(40.dp).height(16.dp).clip(RoundedCornerShape(4.dp)).shimmerEffect())
                } else {
                    Text(if (isDeficit) "FAT BURN ZONE" else "BALANCED", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = if (isDeficit) Color(0xFFD32F2F) else Color(0xFF4CAF50))
                }
            }
            Spacer(modifier = Modifier.height(16.dp))
            Text("NET CALORIES (INTAKE - BURN)", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = if (isDeficit) Color(0xFFD32F2F).copy(alpha=0.7f) else Color.Gray, letterSpacing = 0.5.sp)
            if (isLoading) {
                Box(modifier = Modifier.padding(top = 8.dp).width(100.dp).height(24.dp).clip(RoundedCornerShape(4.dp)).shimmerEffect())
            } else {
                Row(verticalAlignment = Alignment.Bottom) {
                    Text("${Math.abs(netCalories)}", fontSize = 28.sp, fontWeight = FontWeight.ExtraBold, color = if (isDeficit) Color(0xFFD32F2F) else TextPrimary)
                    Text(" kcal ${if (isDeficit) "deficit" else "remaining"}", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = if (isDeficit) Color(0xFFD32F2F).copy(alpha=0.8f) else Color.Gray, modifier = Modifier.padding(bottom = 4.dp, start = 4.dp))
                }
                if (isDeficit) {
                    Spacer(modifier = Modifier.height(8.dp))
                    Text("🔥 You burned $totalBurned kcal total today! Great job staying active.", fontSize = 12.sp, color = Color(0xFFD32F2F).copy(alpha=0.9f))
                }
            }
        }
    }
}

@Composable
fun OverviewCard(title: String, value: String, unit: String, status: String, statusColor: Color, icon: ImageVector, iconBg: Color, iconTint: Color, isLoading: Boolean, onClick: () -> Unit) {
    Surface(
        modifier = Modifier.fillMaxWidth().shadow(8.dp, RoundedCornerShape(20.dp), spotColor = Color(0x1A000000)).clickable { onClick() },
        shape = RoundedCornerShape(20.dp), color = Color.White
    ) {
        Column(modifier = Modifier.padding(20.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Box(modifier = Modifier.size(48.dp).background(iconBg, RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) {
                    Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(24.dp))
                }
                if (isLoading) Box(modifier = Modifier.width(40.dp).height(16.dp).clip(RoundedCornerShape(4.dp)).shimmerEffect())
                else Text(status, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = statusColor)
            }
            Spacer(modifier = Modifier.height(16.dp))
            Text(title, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color.Gray, letterSpacing = 0.5.sp)
            if (isLoading) {
                Box(modifier = Modifier.padding(top = 8.dp).width(100.dp).height(24.dp).clip(RoundedCornerShape(4.dp)).shimmerEffect())
            } else {
                Row(verticalAlignment = Alignment.Bottom) {
                    Text(value, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
                    if (unit.isNotEmpty()) Text(" $unit", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = Color.Gray, modifier = Modifier.padding(bottom = 3.dp))
                }
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
fun HomePreview() { VitasyncTheme { MainScreenNavigation() } }