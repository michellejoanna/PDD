package com.simats.vitasync.service

import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

object RetrofitClient {
    // The live API (same server and accounts as the web app). For a laptop server use e.g. "http://10.0.2.2:5000/".
    const val BASE_URL = "https://pdd-lovat.vercel.app/"

    // Retrofit leaves body() empty on 4xx/5xx; the API's reason ("Invalid email or password.") is in errorBody.
    fun errorMessage(response: retrofit2.Response<*>, fallback: String): String =
        runCatching { org.json.JSONObject(response.errorBody()!!.string()).getString("message") }.getOrDefault(fallback)

    const val NO_CONNECTION = "Can't reach the VitaSync server. Check your internet connection and try again."

    // NEW: Extended timeouts for Gemini AI Processing (60 seconds)
    private val client = OkHttpClient.Builder()
        .connectTimeout(60, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .build()

    val api: ApiService by lazy {
        Retrofit.Builder()
            .baseUrl(BASE_URL)
            .client(client) // NEW: Attach the patient client
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(ApiService::class.java)
    }
}