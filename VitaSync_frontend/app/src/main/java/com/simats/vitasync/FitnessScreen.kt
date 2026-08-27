package com.simats.vitasync

import android.content.Context
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import androidx.navigation.compose.rememberNavController
import com.airbnb.lottie.compose.LottieAnimation
import com.airbnb.lottie.compose.LottieCompositionSpec
import com.airbnb.lottie.compose.LottieConstants
import com.airbnb.lottie.compose.animateLottieCompositionAsState
import com.airbnb.lottie.compose.rememberLottieComposition
import com.simats.vitasync.apidata.FitnessPlanItem
import com.simats.vitasync.apidata.WorkoutLogItem
import com.simats.vitasync.service.RetrofitClient
import com.simats.vitasync.ui.theme.*
import kotlinx.coroutines.launch
import java.util.Date
import kotlin.math.abs

@Composable
fun FitnessScreen(navController: NavController) {
    val context = LocalContext.current
    val sharedPrefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)

    val hasHeight = sharedPrefs.getString("HEIGHT", "")?.isNotEmpty() == true
    val hasWeight = sharedPrefs.getString("WEIGHT", "")?.isNotEmpty() == true
    val hasRegion = sharedPrefs.getString("REGION", "")?.isNotEmpty() == true
    val hasDob = sharedPrefs.getString("DOB", "")?.isNotEmpty() == true
    val hasGender = sharedPrefs.getString("GENDER", "")?.isNotEmpty() == true
    val isProfileComplete = hasHeight && hasWeight && hasRegion && hasDob && hasGender

    val userId = sharedPrefs.getInt("USER_ID", -1)

    // UI States: 0 = No Plan, 1 = Active, 2 = Day 8 Lockout, 3 = Victory!
    var uiState by remember { mutableStateOf(0) }
    var isLoadingData by remember { mutableStateOf(true) }
    var activePlan by remember { mutableStateOf<FitnessPlanItem?>(null) }

    // NEW: Database History State & Full Blueprint for smart history tracking
    var workoutHistory by remember { mutableStateOf<List<WorkoutLogItem>>(emptyList()) }
    var fullBlueprint by remember { mutableStateOf<List<FitnessPlanItem>>(emptyList()) }
    var daysActiveGlobal by remember { mutableStateOf(0) }
    val coroutineScope = rememberCoroutineScope()

    // Unified fetch logic matching NutritionScreen
    fun loadBlueprint() {
        isLoadingData = true
        coroutineScope.launch {
            if (userId != -1 && isProfileComplete) {
                try {
                    val devOffset = sharedPrefs.getInt("DEV_TIME_OFFSET", 0) // NEW: Get local offset
                    val response = RetrofitClient.api.getBlueprint(userId, devOffset)
                    if (response.isSuccessful && response.body()?.fitness_plan != null) {

                        // NEW: Load true history from the database!
                        workoutHistory = response.body()!!.workout_history ?: emptyList()

                        val blueprintList = response.body()!!.fitness_plan!!
                        if (blueprintList.isNotEmpty()) {
                            val daysActiveApi = response.body()!!.days_active ?: 0

                            // Save globally for the Historical Cards
                            fullBlueprint = blueprintList
                            daysActiveGlobal = daysActiveApi

                            // Dynamically cycle through the 7 days instead of hardcoding [0]!
                            activePlan = blueprintList[daysActiveApi % blueprintList.size]

                            // Save days_active to SharedPreferences for the calendar math
                            sharedPrefs.edit().putInt("DAYS_ACTIVE_GLOBAL", daysActiveApi).apply()

                            // PHASE 38 CRASH FIX: Safely wrap the scheduler in case the NotificationScheduler file is missing from the project path!
                            activePlan?.let { plan ->
                                try {
                                    com.simats.vitasync.service.NotificationScheduler.scheduleWorkoutAlarms(context, plan.exercise, plan.target_reps)
                                } catch (e: NoClassDefFoundError) {
                                    e.printStackTrace()
                                } catch (e: Exception) {
                                    e.printStackTrace()
                                }
                            }

                            // PHASE 37 FIX: Sync with the Nutrition testing button!
                            val isTestingDay8 = sharedPrefs.getBoolean("FORCE_DAY_8_TEST", false)

                            // Auto-Trigger Check-In Lockout
                            if (response.body()!!.needs_checkin == true || isTestingDay8) {
                                uiState = 2
                            } else if (uiState != 2 && uiState != 3) {
                                uiState = 1
                            }
                        }
                    } else {
                        if (uiState != 2 && uiState != 3) uiState = 0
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
            Column(
                modifier = Modifier.fillMaxSize().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center
            ) {
                Box(modifier = Modifier.size(100.dp).background(Color(0xFFFFF3E0), CircleShape), contentAlignment = Alignment.Center) {
                    Icon(Icons.Default.FitnessCenter, contentDescription = null, tint = BrandOrange, modifier = Modifier.size(48.dp))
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
        } else {
            when (uiState) {
                0 -> EmptyFitnessState(navController)
                1 -> ActiveFitnessDashboard(
                    navController = navController,
                    activePlan = activePlan,
                    workoutHistory = workoutHistory, // NEW: Pass the database history down!
                    fullBlueprint = fullBlueprint,   // NEW: Pass full blueprint down
                    daysActiveGlobal = daysActiveGlobal // NEW: Pass active days down
                )
                2 -> FitnessDay8LockoutState(navController)
                3 -> FitnessGoalSuccessCelebration()
            }
        }
    }
}

// --- NEW COMPOSABLES ---

@Composable
fun FitnessDay8LockoutState(navController: NavController) {
    // NEW: Dynamic Week Math
    val context = LocalContext.current
    val sharedPrefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)
    val daysActive = sharedPrefs.getInt("DAYS_ACTIVE_GLOBAL", 0)
    val completedWeek = if (daysActive > 0) (daysActive / 7) else 1

    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Icon(Icons.Default.Lock, contentDescription = null, tint = BrandOrange, modifier = Modifier.size(80.dp))
        Spacer(modifier = Modifier.height(24.dp))
        // NEW: Dynamic Week Text
        Text("Week $completedWeek Complete!", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
        Spacer(modifier = Modifier.height(12.dp))
        Text("Your weekly workout schedule is locked. Please head to the Nutrition tab to submit your mandatory AI Check-In Report.", textAlign = TextAlign.Center, color = Color.Gray, lineHeight = 22.sp)
        Spacer(modifier = Modifier.height(40.dp))
        Button(
            onClick = {
                navController.navigate("nutrition") {
                    popUpTo(navController.graph.startDestinationId) { saveState = true }
                    launchSingleTop = true
                    restoreState = true
                }
            },
            modifier = Modifier.fillMaxWidth().height(56.dp), colors = ButtonDefaults.buttonColors(containerColor = BrandOrange), shape = RoundedCornerShape(16.dp)
        ) {
            Text("Go to Weekly Report", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color.White)
        }
    }
}

@Composable
fun FitnessGoalSuccessCelebration() {
    // NEW: Context and Math
    val context = LocalContext.current
    val sharedPrefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)
    val daysActive = sharedPrefs.getInt("DAYS_ACTIVE_GLOBAL", 0)
    val completedWeek = if (daysActive > 0) (daysActive / 7) else 1

    Column(
        modifier = Modifier.fillMaxSize().background(Color(0xFFFAFAFA)),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        val composition by rememberLottieComposition(LottieCompositionSpec.Url("https://lottie.host/17eb6a87-c1df-4b47-b844-315e7960682b/sYqQyvUeQd.json"))
        val progress by animateLottieCompositionAsState(composition, iterations = LottieConstants.IterateForever)
        LottieAnimation(composition = composition, progress = { progress }, modifier = Modifier.size(300.dp))

        Spacer(modifier = Modifier.height(24.dp))
        // NEW: Dynamic text
        Text("WEEK $completedWeek GOAL ACHIEVED!", fontSize = 32.sp, fontWeight = FontWeight.Black, color = BrandOrange, letterSpacing = 2.sp)
        Spacer(modifier = Modifier.height(12.dp))
        Text("Your body has transformed. Head over to the Nutrition tab to establish your next milestone.", textAlign = TextAlign.Center, color = Color.DarkGray, fontSize = 16.sp, modifier = Modifier.padding(horizontal = 32.dp))
    }
}

// --- EXISTING COMPOSABLES ---

@Composable
fun EmptyFitnessState(navController: NavController) {
    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Icon(Icons.Default.DirectionsRun, contentDescription = null, tint = BrandOrange, modifier = Modifier.size(80.dp))
        Spacer(modifier = Modifier.height(24.dp))
        Text("No Active Workout Plan", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
        Spacer(modifier = Modifier.height(12.dp))
        Text("Head over to the Nutrition tab and set your health goal to let our AI generate your Master Blueprint.", textAlign = TextAlign.Center, color = Color.Gray, lineHeight = 22.sp)
        Spacer(modifier = Modifier.height(40.dp))
        Button(
            onClick = {
                navController.navigate("nutrition") {
                    popUpTo(navController.graph.startDestinationId) { saveState = true }
                    launchSingleTop = true
                    restoreState = true
                }
            },
            modifier = Modifier.fillMaxWidth().height(56.dp), colors = ButtonDefaults.buttonColors(containerColor = BrandOrange), shape = RoundedCornerShape(16.dp)
        ) {
            Text("Set Goal in Nutrition", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color.White)
        }
    }
}

@Composable
fun ActiveFitnessDashboard(
    navController: NavController,
    activePlan: FitnessPlanItem?,
    workoutHistory: List<WorkoutLogItem>,
    fullBlueprint: List<FitnessPlanItem>, // NEW: Added to signature
    daysActiveGlobal: Int // NEW: Added to signature
) {
    val context = LocalContext.current
    val sharedPrefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)

    // Fetch days_active safely (default to 0 if null/empty)
    val daysActive = sharedPrefs.getInt("DAYS_ACTIVE_GLOBAL", 0)
    val devOffset = sharedPrefs.getInt("DEV_TIME_OFFSET", 0) // NEW: Get the Time Machine offset

    // History Interaction State
    var selectedDateOffset by remember { mutableStateOf(0) } // 0 = Today

    // FIX: Apply Dev Offset to all calendar math!
    val cal = Calendar.getInstance()
    cal.add(Calendar.DAY_OF_YEAR, devOffset) // Shift to simulated today
    cal.add(Calendar.DAY_OF_YEAR, -selectedDateOffset) // Shift back if viewing history
    val selectedDateKey = SimpleDateFormat("yyyyMMdd", Locale.getDefault()).format(cal.time)

    // Format the date specifically for the card title (e.g. "MAR 29")
    val titleDateFormat = SimpleDateFormat("MMM d", Locale.getDefault()).format(cal.time).uppercase()
    val cardTitle = if (selectedDateOffset == 0) "TODAY'S CALORIES BURNED" else "$titleDateFormat CALORIES BURNED"

    // Calculate active seconds specifically for "Today" (if they are currently exercising)
    val activeSeconds = if (selectedDateOffset == 0) sharedPrefs.getInt("ACTIVE_SECONDS_$selectedDateKey", 0) else 0
    val defaultCals = if (selectedDateOffset == 0) (activeSeconds / 60.0 * 8.0).toInt() else 0

    // NEW: Pull the true calories burned directly from the Server Database log for that date!
    val matchingLog = workoutHistory.find { it.date == selectedDateKey }
    val burnedCals = matchingLog?.calories_burned ?: sharedPrefs.getInt("CALORIES_BURNED_$selectedDateKey", defaultCals)

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 24.dp),
        contentPadding = PaddingValues(top = 48.dp, bottom = 120.dp)
    ) {
        item { Text(text = "My Fitness Plan", fontSize = 26.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary) }
        item { Spacer(modifier = Modifier.height(24.dp)) }

        // Dynamic State UI
        if (selectedDateOffset == 0) {
            val todayCal = Calendar.getInstance()
            todayCal.add(Calendar.DAY_OF_YEAR, devOffset)
            val todayKey = SimpleDateFormat("yyyyMMdd", Locale.getDefault()).format(todayCal.time)
            item { TodaysFocusCard(navController, activePlan, sharedPrefs, todayKey, workoutHistory) }
        } else {
            // NEW: Pass all the extra data down to the Historical Card so it can do the math!
            item { HistoricalFocusCard(selectedDateOffset, devOffset, workoutHistory, sharedPrefs, fullBlueprint, daysActiveGlobal) }
        }

        item { Spacer(modifier = Modifier.height(32.dp)) }

        // PHASE 38 FIX: Week Wrap-Around Math & Dynamic Week Counter
        item {
            val currentWeek = (daysActive / 7) + 1
            val currentDayOfWeek = (daysActive % 7) + 1

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Weekly Log (Week $currentWeek)", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                Box(modifier = Modifier.background(BrandOrange.copy(alpha=0.1f), RoundedCornerShape(8.dp)).padding(horizontal = 10.dp, vertical = 4.dp)) {
                    Text("DAY $currentDayOfWeek OF 7", fontSize = 12.sp, fontWeight = FontWeight.ExtraBold, color = BrandOrange)
                }
            }
        }

        item { Spacer(modifier = Modifier.height(16.dp)) }

        // Interactive 7-Day Log
        item {
            WeeklyScheduleRow(
                activeExercise = activePlan?.exercise ?: "Rest",
                selectedOffset = selectedDateOffset,
                daysActive = daysActive,
                devOffset = devOffset, // FIX: Pass offset to the row
                onDaySelected = { offset -> selectedDateOffset = offset }
            )
        }

        item { Spacer(modifier = Modifier.height(24.dp)) }

        // Pass the dynamic card title
        item { CaloriesBurnedDarkCard(burnedCals, cardTitle) }
    }
}

@Composable
fun TodaysFocusCard(navController: NavController, activePlan: FitnessPlanItem?, sharedPrefs: android.content.SharedPreferences, todayKey: String, workoutHistory: List<WorkoutLogItem>) {
    val focusTitle = activePlan?.focus ?: "Cardio Blast"
    val exerciseName = activePlan?.exercise ?: "Jumping Jacks"
    val targetReps = activePlan?.target_reps ?: 30

    // Logic for Resume Session Button
    val remainingReps = sharedPrefs.getInt("REMAINING_REPS_$todayKey", targetReps)

// FIX: Only mark as completed if remaining reps hit 0, or if the local completed flag is explicitly true.
// Removed workoutHistory.any { ... } because partial reps create a history log.
    val isCompleted = remainingReps <= 0 || sharedPrefs.getBoolean("COMPLETED_$todayKey", false)

    Surface(modifier = Modifier.fillMaxWidth().shadow(15.dp, RoundedCornerShape(24.dp), spotColor = Color(0x1A000000)), shape = RoundedCornerShape(24.dp), color = Color.White) {
        Column {
            Box(modifier = Modifier.fillMaxWidth().height(180.dp).background(Brush.verticalGradient(listOf(Color(0xFFE0F7FA), Color(0xFFB2EBF2)))), contentAlignment = Alignment.Center) {
                Icon(Icons.Default.FitnessCenter, contentDescription = null, tint = Color.White, modifier = Modifier.size(60.dp))
                Text(exerciseName.uppercase(), color = Color.White, fontWeight = FontWeight.Bold, modifier = Modifier.align(Alignment.BottomCenter).padding(bottom = 12.dp))
            }
            Column(modifier = Modifier.padding(20.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Top) {
                    Column(modifier = Modifier.weight(1f, fill = false).padding(end = 16.dp)) {
                        Text("Today's Focus:", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = Color.Gray)
                        Spacer(modifier = Modifier.height(2.dp))
                        Text(focusTitle, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary, lineHeight = 26.sp)
                    }
                    Box(modifier = Modifier.background(Color(0xFFFFF3E0), RoundedCornerShape(12.dp)).padding(horizontal = 12.dp, vertical = 6.dp)) {
                        Text("TODAY", fontSize = 12.sp, fontWeight = FontWeight.ExtraBold, color = BrandOrange, maxLines = 1)
                    }
                }
                Spacer(modifier = Modifier.height(12.dp))

                if (isCompleted) {
                    Text("Session Completed! Great job hitting your daily goal.", fontSize = 14.sp, color = Color(0xFF4CAF50), fontWeight = FontWeight.Bold)
                } else {
                    Text("Complete $targetReps reps of $exerciseName to hit your daily goal.", fontSize = 14.sp, color = Color.Gray)
                }

                Spacer(modifier = Modifier.height(16.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.BarChart, contentDescription = null, tint = Color.Gray, modifier = Modifier.size(16.dp)); Spacer(modifier = Modifier.width(4.dp))
                    Text("Custom AI", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = Color.DarkGray)
                }
                Spacer(modifier = Modifier.height(24.dp))

                if (!isCompleted) {
                    Button(
                        onClick = {
                            // Explicitly tell the ML Camera WHICH exercise to look for!
                            sharedPrefs.edit()
                                .putInt("TARGET_REPS", targetReps)
                                .putString("EXPECTED_EXERCISE_$todayKey", exerciseName.lowercase(Locale.getDefault()).replace(" ", "_"))
                                .apply()

                            navController.navigate("live_workout")
                        },
                        modifier = Modifier.fillMaxWidth().height(56.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent),
                        contentPadding = PaddingValues(),
                        shape = RoundedCornerShape(16.dp)
                    ) {
                        Box(modifier = Modifier.fillMaxSize().background(Brush.linearGradient(listOf(BrandYellow, BrandOrange))), contentAlignment = Alignment.Center) {
                            val btnText = if (remainingReps < targetReps && remainingReps > 0) "Resume Session" else "Start Session (ML Tracking)"
                            Text(text = btnText, color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun HistoricalFocusCard(offsetDays: Int, devOffset: Int, workoutHistory: List<WorkoutLogItem>, sharedPrefs: android.content.SharedPreferences, fullBlueprint: List<FitnessPlanItem>, currentDaysActive: Int) {
    val cal = Calendar.getInstance()
    cal.add(Calendar.DAY_OF_YEAR, devOffset)
    cal.add(Calendar.DAY_OF_YEAR, -offsetDays)
    val dateKey = SimpleDateFormat("yyyyMMdd", Locale.getDefault()).format(cal.time)
    val displayDate = SimpleDateFormat("EEEE, MMM d", Locale.getDefault()).format(cal.time)

    // 1. Mathematically calculate what they were SUPPOSED to do that day!
    val historicalDayIndex = (currentDaysActive - offsetDays) % fullBlueprint.size
    val prescribedPlan = if (historicalDayIndex >= 0 && fullBlueprint.isNotEmpty()) fullBlueprint[historicalDayIndex] else null
    val targetExercise = prescribedPlan?.exercise ?: "Rest Day"
    val targetReps = prescribedPlan?.target_reps ?: 0

    // 2. Fetch what they ACTUALLY did (Server first, then local fallback for partials)
    val matchingLog = workoutHistory.find { it.date == dateKey }
    val serverCompleted = matchingLog != null
    val localCompleted = sharedPrefs.getBoolean("COMPLETED_$dateKey", false)

    // Calculate partial reps FIRST so it exists before we check isCompleted
    val remainingReps = sharedPrefs.getInt("REMAINING_REPS_$dateKey", targetReps)
    val repsDone = targetReps - remainingReps

    val isCompleted = repsDone >= targetReps || localCompleted

    val histCals = matchingLog?.calories_burned ?: sharedPrefs.getInt("CALORIES_BURNED_$dateKey", 0)

    Surface(modifier = Modifier.fillMaxWidth().shadow(15.dp, RoundedCornerShape(24.dp), spotColor = Color(0x1A000000)), shape = RoundedCornerShape(24.dp), color = Color.White) {
        Column {
            val bgGradient = if (isCompleted) listOf(Color(0xFFE8F5E9), Color(0xFFC8E6C9)) else listOf(Color(0xFFFFEBEE), Color(0xFFFFCDD2))

            Box(modifier = Modifier.fillMaxWidth().height(140.dp).background(Brush.verticalGradient(bgGradient)), contentAlignment = Alignment.Center) {
                Icon(if (isCompleted) Icons.Default.CheckCircle else Icons.Default.Cancel, contentDescription = null, tint = Color.White, modifier = Modifier.size(60.dp))
            }
            Column(modifier = Modifier.padding(20.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(displayDate, fontSize = 20.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                    Box(modifier = Modifier.background(if (isCompleted) Color(0xFFE8F5E9) else Color(0xFFFFEBEE), RoundedCornerShape(8.dp)).padding(horizontal = 10.dp, vertical = 4.dp)) {
                        Text(if (isCompleted) "COMPLETED" else "MISSED", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = if (isCompleted) Color(0xFF4CAF50) else Color.Red)
                    }
                }
                Spacer(modifier = Modifier.height(16.dp))

                val textStyle = if (isCompleted) TextDecoration.LineThrough else TextDecoration.None
                Text(targetExercise.uppercase(), fontSize = 18.sp, fontWeight = FontWeight.ExtraBold, color = Color.Gray, textDecoration = textStyle)

                Spacer(modifier = Modifier.height(8.dp))

                // Dynamic Status Text based on partial completion!
                if (isCompleted) {
                    Text("+ $histCals kcal burned (Completed $targetReps reps)", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Color(0xFF4CAF50))
                } else if (repsDone > 0 || histCals > 0) {
                    Text("- Partial: Finished $repsDone/$targetReps reps.\n+ Burned $histCals kcal.", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Color(0xFFFFA000), lineHeight = 20.sp)
                } else {
                    Text("- 0 kcal burned (Missed 0/$targetReps reps)", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Color.Red)
                }
            }
        }
    }
}

@Composable
fun WeeklyScheduleRow(activeExercise: String, selectedOffset: Int, daysActive: Int, devOffset: Int, onDaySelected: (Int) -> Unit) {
    val dayFormat = SimpleDateFormat("EEE", Locale.getDefault())
    val dateFormat = SimpleDateFormat("d", Locale.getDefault())

    // NEW MATH: Dynamically lock the row to the boundaries of the CURRENT week
    val startOfCurrentWeek = (daysActive / 7) * 7

    LazyRow(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        items(7) { index ->
            val cal = Calendar.getInstance()
            cal.add(Calendar.DAY_OF_YEAR, devOffset) // FIX: Shift to simulated today first!

            // Calculate the exact date offset based on the current week's boundary
            val offsetFromToday = (startOfCurrentWeek + index) - daysActive
            cal.add(Calendar.DAY_OF_YEAR, offsetFromToday)
            val dayName = dayFormat.format(cal.time)
            val dateString = dateFormat.format(cal.time)

            // Determine State
            val state = when {
                offsetFromToday < 0 -> DayState.PAST_HISTORY
                offsetFromToday == 0 -> DayState.ACTIVE
                else -> DayState.FUTURE
            }

            // Only 'today' gets the active exercise string.
            val exerciseText = if (state == DayState.ACTIVE) activeExercise else ""

            val isSelected = (offsetFromToday == -selectedOffset && state != DayState.FUTURE)

            DayItem(
                day = dayName,
                date = dateString,
                state = state,
                exercise = exerciseText,
                isSelected = isSelected,
                onClick = {
                    // Only allow clicking Past or Today
                    if (state != DayState.FUTURE) {
                        onDaySelected(abs(offsetFromToday))
                    }
                }
            )
        }
    }
}

enum class DayState { PAST_HISTORY, ACTIVE, FUTURE }

@Composable
fun DayItem(day: String, date: String, state: DayState, exercise: String, isSelected: Boolean, onClick: () -> Unit) {
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(end = 12.dp)) {
        Box(
            modifier = Modifier.size(50.dp).clip(CircleShape).background(
                when {
                    isSelected -> BrandOrange.copy(alpha = 0.1f)
                    state == DayState.FUTURE -> Color(0xFFEEEEEE) // Grey out future
                    state == DayState.PAST_HISTORY -> Color(0xFFF5F5F5)
                    else -> Color.White // Active
                }
            ).border(
                width = if (isSelected || state == DayState.ACTIVE) 2.dp else 0.dp,
                color = if (isSelected || state == DayState.ACTIVE) BrandOrange else Color.Transparent,
                shape = CircleShape
            ).clickable(enabled = state != DayState.FUTURE) { onClick() },
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = date,
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                color = when {
                    state == DayState.FUTURE -> Color.LightGray
                    isSelected || state == DayState.ACTIVE -> BrandOrange
                    else -> Color.Gray
                }
            )
        }
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = day,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            color = when {
                state == DayState.FUTURE -> Color.LightGray
                isSelected || state == DayState.ACTIVE -> BrandOrange
                else -> Color.Gray
            }
        )
    }
}

@Composable
fun CaloriesBurnedDarkCard(caloriesBurned: Int, dynamicTitle: String) {
    var animationTriggered by remember { mutableStateOf(false) }
    val animatedProgress by animateFloatAsState(targetValue = if (animationTriggered) (caloriesBurned / 500f).coerceIn(0f, 1f) else 0f, animationSpec = tween(1500), label = "")
    LaunchedEffect(caloriesBurned) { // Restart animation when calories change
        animationTriggered = false
        kotlinx.coroutines.delay(50)
        animationTriggered = true
    }

    Surface(modifier = Modifier.fillMaxWidth().shadow(15.dp, RoundedCornerShape(24.dp), spotColor = Color(0x33000000)), shape = RoundedCornerShape(24.dp), color = Color(0xFF161B26)) {
        Row(modifier = Modifier.padding(24.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Column {
                Text(dynamicTitle, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color(0xFF8E95A3), letterSpacing = 1.sp); Spacer(modifier = Modifier.height(8.dp))
                Row(verticalAlignment = Alignment.Bottom) { Text("$caloriesBurned", fontSize = 32.sp, fontWeight = FontWeight.ExtraBold, color = Color.White); Text(" kcal", fontSize = 14.sp, fontWeight = FontWeight.Medium, color = Color(0xFF8E95A3), modifier = Modifier.padding(bottom = 4.dp, start = 4.dp)) }
            }
            Box(modifier = Modifier.size(60.dp), contentAlignment = Alignment.Center) {
                Canvas(modifier = Modifier.size(60.dp)) {
                    drawArc(color = Color(0xFF252B38), startAngle = 0f, sweepAngle = 360f, useCenter = false, style = Stroke(width = 16f, cap = StrokeCap.Round))
                    drawArc(brush = Brush.sweepGradient(listOf(BrandYellow, BrandOrange, BrandYellow)), startAngle = -90f, sweepAngle = 360f * animatedProgress, useCenter = false, style = Stroke(width = 16f, cap = StrokeCap.Round))
                }
                Text("${(animatedProgress * 100).toInt()}%", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Color.White)
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
fun FitnessPreview() {
    VitasyncTheme {
        FitnessScreen(navController = rememberNavController())
    }
}