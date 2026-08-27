package com.simats.vitasync.service

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import com.simats.vitasync.apidata.NutritionPlanItem
import java.text.SimpleDateFormat
import java.util.*

object NotificationScheduler {

    fun scheduleWorkoutAlarms(context: Context, exerciseName: String, reps: Int) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

        // 1. Schedule 6:00 PM Alarm
        val cal6PM = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 18)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
        }
        if (cal6PM.timeInMillis <= System.currentTimeMillis()) cal6PM.add(Calendar.DAY_OF_YEAR, 1)

        setExactAlarm(
            context, alarmManager, cal6PM.timeInMillis, 600, "WORKOUT",
            "Evening Workout Reminder",
            "Ready for your focus? 💪 Open the AI Camera and crush your $reps $exerciseName!"
        )

        // 2. Schedule 10:00 PM Alarm
        val cal10PM = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 22)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
        }
        if (cal10PM.timeInMillis <= System.currentTimeMillis()) cal10PM.add(Calendar.DAY_OF_YEAR, 1)

        setExactAlarm(
            context, alarmManager, cal10PM.timeInMillis, 1000, "WORKOUT",
            "Last Chance for Activity",
            "The day is almost over! Finish your $exerciseName session to hit your daily goal before midnight."
        )
    }

    fun scheduleMealAlarms(context: Context, meals: List<NutritionPlanItem>) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val sdf = SimpleDateFormat("hh:mm a", Locale.getDefault())

        meals.forEachIndexed { index, meal ->
            try {
                val mealDate = sdf.parse(meal.time)
                val cal = Calendar.getInstance()

                if (mealDate != null) {
                    val parsedCal = Calendar.getInstance().apply { time = mealDate }
                    cal.set(Calendar.HOUR_OF_DAY, parsedCal.get(Calendar.HOUR_OF_DAY))
                    cal.set(Calendar.MINUTE, parsedCal.get(Calendar.MINUTE))
                    cal.set(Calendar.SECOND, 0)

                    // Add the 30-minute extra time buffer you requested
                    cal.add(Calendar.MINUTE, 30)

                    // If time already passed today, schedule for tomorrow
                    if (cal.timeInMillis <= System.currentTimeMillis()) {
                        cal.add(Calendar.DAY_OF_YEAR, 1)
                    }

                    setExactAlarm(
                        context, alarmManager, cal.timeInMillis, 200 + index, "MEAL",
                        "Time for ${meal.meal_type}! 🕒",
                        "Don't forget your ${meal.food} to hit your ${meal.calories} kcal target."
                    )
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }


    private fun setExactAlarm(context: Context, alarmManager: AlarmManager, timeInMillis: Long, requestCode: Int, type: String, title: String, message: String) {
        val intent = Intent(context, AlarmReceiver::class.java).apply {
            putExtra("EXTRA_TYPE", type)
            putExtra("EXTRA_TITLE", title)
            putExtra("EXTRA_MESSAGE", message)
        }

        val pendingIntent = PendingIntent.getBroadcast(
            context, requestCode, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        // PHASE 40 FIX: Removed VIP Pass. Standard, battery-friendly alarm that entirely bypasses SecurityExceptions!
        alarmManager.set(AlarmManager.RTC_WAKEUP, timeInMillis, pendingIntent)
    }

}
