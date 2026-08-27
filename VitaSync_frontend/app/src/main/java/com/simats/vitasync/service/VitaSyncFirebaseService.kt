package com.simats.vitasync.service

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.util.Log
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import java.util.Calendar

class VitaSyncFirebaseService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        Log.d("FCM", "New Firebase Token: $token")
        // TODO: Later, we will send this token to your Flask server so it knows exactly which phone to ping!
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)

        // This triggers when Flask sends the silent "Blueprint Ready" message
        if (remoteMessage.data.isNotEmpty()) {
            val mealName = remoteMessage.data["meal_name"] ?: "Your next meal"
            val targetHour = remoteMessage.data["target_hour"]?.toIntOrNull() ?: 10 // e.g., 10 for 10:00 AM
            val targetMinute = remoteMessage.data["target_minute"]?.toIntOrNull() ?: 0

            scheduleOfflineAlarm(applicationContext, mealName, targetHour, targetMinute)
        }
    }

    private fun scheduleOfflineAlarm(context: Context, mealName: String, hour: Int, minute: Int) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

        val intent = Intent(context, AlarmReceiver::class.java).apply {
            putExtra("EXTRA_TITLE", "Time to Eat! \uD83C\uDF7D\uFE0F")
            putExtra("EXTRA_MESSAGE", "Your $mealName deadline is approaching. Don't forget to scan it!")
        }

        // Unique ID for the alarm so they don't overwrite each other
        val pendingIntentId = (hour * 100) + minute

        val pendingIntent = PendingIntent.getBroadcast(
            context,
            pendingIntentId,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        // Set the exact time for the offline alarm
        val calendar = Calendar.getInstance().apply {
            timeInMillis = System.currentTimeMillis()
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)

            // If the time has already passed today, schedule for tomorrow
            if (timeInMillis <= System.currentTimeMillis()) {
                add(Calendar.DAY_OF_YEAR, 1)
            }
        }

        // setExactAndAllowWhileIdle is the magic command that wakes the phone up even in Deep Sleep
        try {
            alarmManager.setExactAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP,
                calendar.timeInMillis,
                pendingIntent
            )
            Log.d("OfflineAlarm", "Alarm scheduled for $hour:$minute")
        } catch (e: SecurityException) {
            // Android 14+ requires explicit user permission for exact alarms, we will handle this in UI
            Log.e("OfflineAlarm", "Exact alarm permission missing: ${e.message}")
        }
    }
}