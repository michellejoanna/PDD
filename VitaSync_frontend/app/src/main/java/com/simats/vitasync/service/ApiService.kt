package com.simats.vitasync.service

import com.simats.vitasync.apidata.ApiResponse
import com.simats.vitasync.apidata.LogWorkoutRequest
import com.simats.vitasync.apidata.LogWorkoutResponse
import com.simats.vitasync.apidata.LoginRequest
import com.simats.vitasync.apidata.SignupRequest
import com.simats.vitasync.apidata.ChangePasswordRequest // PHASE 40 FIX: Explicit Import
import okhttp3.MultipartBody
import okhttp3.RequestBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.Multipart
import retrofit2.http.POST
import retrofit2.http.Part

// API Endpoints connecting to app.py
interface ApiService {
    @POST("/signup")
    suspend fun signupUser(@Body request: SignupRequest): Response<ApiResponse>

    @POST("/login")
    suspend fun loginUser(@Body request: LoginRequest): Response<ApiResponse>

    // New Endpoint for Image & Profile Data Upload
    // New Endpoint for Image & Profile Data Upload
    // New Endpoint for Image & Profile Data Upload
    @Multipart
    @POST("/update_profile")
    suspend fun updateProfile(
        @Part("user_id") userId: RequestBody,
        @Part("username") username: RequestBody,
        @Part("full_name") fullName: RequestBody,
        @Part("height") height: RequestBody,
        @Part("weight") weight: RequestBody,
        @Part("phone") phone: RequestBody,
        @Part("dob") dob: RequestBody,
        @Part("gender") gender: RequestBody,           // NEW
        @Part("nationality") nationality: RequestBody,
        @Part("region") region: RequestBody,
        @Part profileImage: MultipartBody.Part?
    ): Response<ApiResponse>

    // FIX: Added dev_offset to Home API calls
    @retrofit2.http.GET("/get_home_data")
    suspend fun getHomeData(
        @retrofit2.http.Query("user_id") userId: Int,
        @retrofit2.http.Query("dev_offset") devOffset: Int
    ): Response<com.simats.vitasync.apidata.HomeDataResponse>

    // NEW: Fetch Profile Data for persistence
    @retrofit2.http.GET("/get_profile")
    suspend fun getProfile(@retrofit2.http.Query("user_id") userId: Int): Response<com.simats.vitasync.apidata.UserProfileResponse>

    // Chatbot Endpoint
    @POST("/ask_ai")
    suspend fun askAi(@Body request: com.simats.vitasync.apidata.ChatRequest): Response<com.simats.vitasync.apidata.ChatResponse>

    // NEW: Neural Scanner Endpoints
    // NEW: Neural Scanner Endpoints
// NEW: Neural Scanner Endpoints
    @Multipart
    @POST("/analyze_food")
    suspend fun analyzeFood(
        @Part("user_id") userId: RequestBody,
        @Part("expected_food") expectedFood: RequestBody?, // NEW: Optional param
        @Part("dev_offset") devOffset: RequestBody, // NEW: Time Machine syncing
        @Part image: MultipartBody.Part
    ): Response<com.simats.vitasync.apidata.FoodScanResponse>

    @POST("/log_meal")
    suspend fun logMeal(@Body request: com.simats.vitasync.apidata.LogMealRequest): Response<com.simats.vitasync.apidata.ApiResponse>

    @POST("/check_feasibility")
    suspend fun checkFeasibility(@Body request: com.simats.vitasync.apidata.GoalFeasibilityRequest): Response<com.simats.vitasync.apidata.GoalFeasibilityResponse>

    // NEW: Fetch Master Blueprint with Time Machine Offset
    @retrofit2.http.GET("/get_blueprint")
    suspend fun getBlueprint(
        @retrofit2.http.Query("user_id") userId: Int,
        @retrofit2.http.Query("dev_offset") devOffset: Int
    ): Response<com.simats.vitasync.apidata.BlueprintResponse>

    @POST("/cancel_goal")
    suspend fun cancelGoal(@Body request: java.util.HashMap<String, Int>): Response<com.simats.vitasync.apidata.ApiResponse>

    @POST("/get_swap_options")
    suspend fun getSwapOptions(@Body request: com.simats.vitasync.apidata.SwapMealRequest): Response<com.simats.vitasync.apidata.SwapMealResponse>

    @POST("/update_nutrition")
    suspend fun updateNutrition(@Body request: com.simats.vitasync.apidata.UpdateNutritionRequest): Response<com.simats.vitasync.apidata.ApiResponse>

    @POST("/weekly_update")
    suspend fun weeklyUpdate(@Body request: com.simats.vitasync.apidata.WeeklyUpdateRequest): Response<com.simats.vitasync.apidata.WeeklyUpdateResponse>

    @POST("/log_workout") suspend fun logWorkout(@Body request: LogWorkoutRequest): Response<LogWorkoutResponse>


    @retrofit2.http.GET("/get_weekly_stats")
    suspend fun getWeeklyStats(
        @retrofit2.http.Query("user_id") userId: Int,
        @retrofit2.http.Query("dev_offset") devOffset: Int
    ): Response<com.simats.vitasync.apidata.WeeklyStatsResponse>

    // PHASE 26: Delete Account
    @POST("/delete_account")
    suspend fun deleteAccount(@Body request: java.util.HashMap<String, Int>): Response<ApiResponse>

    // PHASE 40 FIX: Use the explicitly imported class to prevent NoClassDefFoundError
    @POST("/change_password")
    suspend fun changePassword(@Body request: ChangePasswordRequest): Response<ApiResponse>


}