package com.simats.vitasync.service

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.simats.vitasync.MainActivity
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class AlarmReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val prefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)

        val type = intent.getStringExtra("EXTRA_TYPE") ?: "GENERAL"
        val title = intent.getStringExtra("EXTRA_TITLE") ?: "VitaSync Alert"
        val message = intent.getStringExtra("EXTRA_MESSAGE") ?: "Time to check your schedule!"

        val todayKey = SimpleDateFormat("yyyyMMdd", Locale.getDefault()).format(Date())

        // --- SMART LOGIC GATES ---
        when (type) {
            "MEAL" -> {
                if (!prefs.getBoolean("NOTIF_MEALS", true)) return // User turned off meal alerts
            }
            "WORKOUT" -> {
                if (!prefs.getBoolean("NOTIF_WORKOUTS", true)) return // User turned off workout alerts

                // If they already completed today's workout, DO NOT nag them!
                if (prefs.getBoolean("COMPLETED_$todayKey", false)) return
            }
            "STEPS" -> {
                if (!prefs.getBoolean("NOTIF_STEPS", true)) return

                // If they already hit 5000+ steps by 6PM, don't nag them to walk!
                val currentSteps = prefs.getInt("SAVED_STEPS_${prefs.getInt("USER_ID", -1)}_$todayKey", 0)
                if (currentSteps >= 5000) return
            }
            "CHECKIN" -> {
                if (!prefs.getBoolean("NOTIF_CHECKIN", true)) return
            }
        }

        showNotification(context, title, message)
    }

    private fun showNotification(context: Context, title: String, message: String) {
        val notificationManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channelId = "vitasync_reminders_channel"

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                "Meal & Workout Reminders",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Offline reminders for your VitaSync schedule"
                enableVibration(true)
            }
            notificationManager.createNotificationChannel(channel)
        }

        val tapIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        }

        // Use FLAG_IMMUTABLE as required by modern Android
        val pendingIntent = PendingIntent.getActivity(
            context,
            0,
            tapIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(context, channelId)
            // Note: Make sure ic_vitasync_logo exists in your res/drawable folder!
            .setSmallIcon(context.resources.getIdentifier("ic_vitasync_logo", "drawable", context.packageName))
            .setContentTitle(title)
            .setContentText(message)
            .setStyle(NotificationCompat.BigTextStyle().bigText(message)) // Allows longer messages to expand
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        notificationManager.notify(System.currentTimeMillis().toInt(), notification)
    }
}