package com.simats.vitasync.apidata

// Data Models for JSON communication with Flask
data class SignupRequest(val full_name: String, val email: String, val password: String)
data class LoginRequest(val email: String, val password: String)
data class ApiResponse(val status: String, val message: String, val user_id: Int? = null, val full_name: String? = null)

// Profile Fetch Model
data class UserProfileResponse(
    val status: String,
    val username: String?,
    val full_name: String?,
    val phone: String?,
    val height: String?,
    val weight: String?,
    val dob: String?,
    val gender: String?,
    val nationality: String?,
    val region: String?,
    val profile_image: String?
)

// Chatbot Request Model
data class ChatRequest(val user_id: Int, val message: String)
data class ChatResponse(val status: String, val reply: String?, val message: String?)

// Home Page Dynamic Data Models
data class HomeDataResponse(
    val status: String,
    val message: String,
    val health_score: Int = 0,
    val health_status: String = "Calculating...", // NEW: Receives dynamic BMI status
    val calories: String = "0",
    val calories_trend: String = "+0%",
    val workout_mins: String = "0",
    val workout_trend: String = "+0%",
    val sleep_duration: String = "0h 0m",
    val sleep_status: String = "Stable"
)

data class FoodScanResponse(
    val status: String,
    val message: String,
    val food_name: String?,
    val calories: Int?,
    val protein_g: Float?,
    val carbs_g: Float?,
    val fats_g: Float?,
    val confidence: Int?,
    val auto_logged: Boolean?
)

data class LogMealRequest(
    val user_id: Int,
    val food_name: String,
    val calories: Int,
    val protein_g: Float,
    val carbs_g: Float,
    val fats_g: Float,
    val meal_type: String,
    val dev_offset: Int = 0 // NEW: Time Machine syncing
)

data class GoalFeasibilityRequest(
    val user_id: Int,
    val goal_type: String,
    val target: String,
    val start_date: String,
    val end_date: String
)

data class GoalFeasibilityResponse(
    val status: String,
    val is_feasible: Boolean?,
    val feedback: String?,
    val message: String?
)

// Master Blueprint Fetch Models
data class FitnessPlanItem(
    val day: String,
    val focus: String,
    val exercise: String,
    val duration_mins: Int,
    val target_reps: Int
)

data class NutritionPlanItem(
    val day: String,
    val meal_type: String,
    val food: String,
    val description: String?, // NEW: Detailed description from AI
    val calories: Int,
    val time: String
)

// NEW: Model to hold historical workout data from the database
data class WorkoutLogItem(
    val date: String,
    val exercise: String,
    val calories_burned: Int,
    val duration_mins: Int
)

data class BlueprintResponse(
    val status: String,
    val message: String?,
    val fitness_plan: List<FitnessPlanItem>?,
    val nutrition_plan: List<NutritionPlanItem>?,
    val consumed_calories: Int?,
    val protein_g: Float?,
    val carbs_g: Float?,
    val fats_g: Float?,
    val needs_checkin: Boolean?,
    val days_active: Int?, // PHASE 17: Calendar offset
    val logged_foods: List<String>?, // NEW: Single source of truth from Database!
    val workout_history: List<WorkoutLogItem>? // NEW: Single source of truth for workouts!
)

// --- PHASE 13/15 MODELS ---

data class SwapMealRequest(
    val user_id: Int,
    val meal_type: String,
    val target_calories: Int
)

data class SwapMealResponse(
    val status: String,
    val message: String?,
    val options: List<NutritionPlanItem>?
)

data class UpdateNutritionRequest(
    val user_id: Int,
    val nutrition_plan: List<NutritionPlanItem>
)

data class WeeklyUpdateRequest(
    val user_id: Int,
    val feedback: String
)

data class WeeklyUpdateResponse(
    val status: String,
    val message: String?,
    val goal_achieved: Boolean?, // NEW: Triggers the Victory Screen!
    val ai_response: String?
)
data class LogWorkoutRequest(
    val user_id: Int,
    val calories_burned: Int,
    val workout_mins: Int,
    val exercise_type: String, // FIXED: Now matches the MySQL database requirements!
    val dev_offset: Int = 0 // NEW: Time Machine syncing for workouts
)

data class LogWorkoutResponse(
    val status: String,
    val message: String?
)

// PHASE 21 MODEL
data class WeeklyStatsResponse(
    val status: String,
    val weekly_burn: List<Float>?,
    val weekly_steps: List<Float>?
)
// PHASE 27 MODEL
data class ChangePasswordRequest(
    val user_id: Int,
    val current_password: String,
    val new_password: String
)