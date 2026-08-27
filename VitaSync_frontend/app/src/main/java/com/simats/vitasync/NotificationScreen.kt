package com.simats.vitasync

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import com.simats.vitasync.ui.theme.BrandOrange
import com.simats.vitasync.ui.theme.TextPrimary

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NotificationScreen(navController: NavController) {
    val context = LocalContext.current
    val sharedPrefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)

    // Load initial states from SharedPreferences (Default to TRUE)
    var mealNotifs by remember { mutableStateOf(sharedPrefs.getBoolean("NOTIF_MEALS", true)) }
    var workoutNotifs by remember { mutableStateOf(sharedPrefs.getBoolean("NOTIF_WORKOUTS", true)) }
    var stepNotifs by remember { mutableStateOf(sharedPrefs.getBoolean("NOTIF_STEPS", true)) }
    var checkinNotifs by remember { mutableStateOf(sharedPrefs.getBoolean("NOTIF_CHECKIN", true)) }

    // Save logic
    fun saveToggle(key: String, value: Boolean) {
        sharedPrefs.edit().putBoolean(key, value).apply()
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Notifications", fontWeight = FontWeight.Bold) },
                navigationIcon = {
                    IconButton(onClick = { navController.popBackStack() }) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back")
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color(0xFFFAFAFA))
            )
        },
        containerColor = Color(0xFFFAFAFA)
    ) { innerPadding ->
        Column(
            modifier = Modifier.fillMaxSize().padding(innerPadding).padding(24.dp)
        ) {
            Text("Push Notifications", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary)
            Spacer(modifier = Modifier.height(8.dp))
            Text("Manage which offline alerts you receive. VitaSync uses smart logic to only notify you when necessary.", color = Color.Gray, fontSize = 14.sp, lineHeight = 22.sp)

            Spacer(modifier = Modifier.height(32.dp))

            ToggleCard(
                title = "Meal Reminders",
                description = "Get alerted 30 mins after your allocated meal time to log your food.",
                icon = Icons.Default.RestaurantMenu,
                isChecked = mealNotifs,
                onCheckedChange = { mealNotifs = it; saveToggle("NOTIF_MEALS", it) }
            )

            Spacer(modifier = Modifier.height(16.dp))

            ToggleCard(
                title = "Workout Motivation",
                description = "Get evening reminders if you haven't finished your daily exercise.",
                icon = Icons.Default.FitnessCenter,
                isChecked = workoutNotifs,
                onCheckedChange = { workoutNotifs = it; saveToggle("NOTIF_WORKOUTS", it) }
            )

            Spacer(modifier = Modifier.height(16.dp))

            ToggleCard(
                title = "Pedometer Push",
                description = "Receive a 6:00 PM nudge if you are falling behind your daily step goal.",
                icon = Icons.Default.DirectionsWalk,
                isChecked = stepNotifs,
                onCheckedChange = { stepNotifs = it; saveToggle("NOTIF_STEPS", it) }
            )

            Spacer(modifier = Modifier.height(16.dp))

            ToggleCard(
                title = "AI Check-in Alerts",
                description = "Reminders on Day 8 to submit your weekly progress report.",
                icon = Icons.Default.EventAvailable,
                isChecked = checkinNotifs,
                onCheckedChange = { checkinNotifs = it; saveToggle("NOTIF_CHECKIN", it) }
            )
        }
    }
}

@Composable
fun ToggleCard(title: String, description: String, icon: ImageVector, isChecked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Surface(
        modifier = Modifier.fillMaxWidth().shadow(6.dp, RoundedCornerShape(16.dp), spotColor = Color(0x1A000000)),
        shape = RoundedCornerShape(16.dp),
        color = Color.White
    ) {
        Row(
            modifier = Modifier.padding(20.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier.size(40.dp).background(Color(0xFFFFF3E0), RoundedCornerShape(8.dp)),
                contentAlignment = Alignment.Center
            ) {
                Icon(icon, contentDescription = null, tint = BrandOrange, modifier = Modifier.size(24.dp))
            }
            Spacer(modifier = Modifier.width(16.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(title, fontSize = 16.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                Spacer(modifier = Modifier.height(4.dp))
                Text(description, fontSize = 12.sp, color = Color.Gray, lineHeight = 16.sp)
            }
            Spacer(modifier = Modifier.width(8.dp))
            Switch(
                checked = isChecked,
                onCheckedChange = onCheckedChange,
                colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = BrandOrange)
            )
        }
    }
}