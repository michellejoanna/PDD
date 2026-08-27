package com.simats.vitasync

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.ViewGroup
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview as CameraPreview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import coil.compose.AsyncImage
import com.airbnb.lottie.compose.LottieAnimation
import com.airbnb.lottie.compose.LottieCompositionSpec
import com.airbnb.lottie.compose.LottieConstants
import com.airbnb.lottie.compose.animateLottieCompositionAsState
import com.airbnb.lottie.compose.rememberLottieComposition
import com.simats.vitasync.apidata.FoodScanResponse
import com.simats.vitasync.apidata.LogMealRequest
import com.simats.vitasync.service.RetrofitClient
import com.simats.vitasync.ui.theme.BrandOrange
import com.simats.vitasync.ui.theme.BrandYellow
import com.simats.vitasync.ui.theme.TextPrimary
import kotlinx.coroutines.launch
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

@Composable
fun NeuralScannerScreen(onBackClick: () -> Unit, expectedFood: String? = null, expectedMealType: String? = null) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val coroutineScope = rememberCoroutineScope()

    var hasCameraPermission by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
        onResult = { isGranted -> hasCameraPermission = isGranted }
    )

    LaunchedEffect(Unit) {
        if (!hasCameraPermission) {
            permissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    val sharedPrefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)
    val userId = sharedPrefs.getInt("USER_ID", -1)

    var isScanning by remember { mutableStateOf(false) }
    var scanResult by remember { mutableStateOf<FoodScanResponse?>(null) }
    var isSaving by remember { mutableStateOf(false) }
    var capturedImageUri by remember { mutableStateOf<Uri?>(null) }

    // Meal Type Dropdown States (Pre-locks if expectedMealType is provided!)
    var expanded by remember { mutableStateOf(false) }
    val mealTypes = listOf("Breakfast", "Lunch", "Dinner", "Snack")
    var selectedMealType by remember { mutableStateOf(expectedMealType ?: mealTypes[3]) }

    val vibrator = ContextCompat.getSystemService(context, Vibrator::class.java)
    val imageCapture = remember { ImageCapture.Builder().build() }

    fun triggerVibration(duration: Long) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator?.vibrate(VibrationEffect.createOneShot(duration, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                vibrator?.vibrate(duration)
            }
        } catch (e: Exception) {}
    }

    Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {

        if (!hasCameraPermission) {
            Column(
                modifier = Modifier.fillMaxSize().padding(32.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                Box(modifier = Modifier.size(120.dp).background(Color(0xFF2D2D2D), CircleShape), contentAlignment = Alignment.Center) {
                    Icon(Icons.Default.CameraAlt, contentDescription = "Camera", tint = BrandOrange, modifier = Modifier.size(64.dp))
                }
                Spacer(modifier = Modifier.height(24.dp))
                Text("Enable Camera Access", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = Color.White)
                Spacer(modifier = Modifier.height(12.dp))
                Button(
                    onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) },
                    modifier = Modifier.fillMaxWidth().height(56.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = BrandOrange)
                ) { Text("Grant Permission", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Color.White) }
            }
        } else {
            // VIEWPORT (Live or Frozen)
            if (capturedImageUri != null) {
                AsyncImage(
                    model = capturedImageUri, contentDescription = "Captured Frame",
                    contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()
                )
            } else {
                AndroidView(
                    factory = { ctx ->
                        val previewView = PreviewView(ctx).apply {
                            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                            scaleType = PreviewView.ScaleType.FILL_CENTER
                        }

                        val cameraProviderFuture = ProcessCameraProvider.getInstance(ctx)
                        cameraProviderFuture.addListener({
                            val cameraProvider = cameraProviderFuture.get()
                            val preview = CameraPreview.Builder().build().also {
                                it.setSurfaceProvider(previewView.surfaceProvider)
                            }
                            try {
                                cameraProvider.unbindAll()
                                cameraProvider.bindToLifecycle(lifecycleOwner, CameraSelector.DEFAULT_BACK_CAMERA, preview, imageCapture)
                            } catch (e: Exception) { e.printStackTrace() }
                        }, ContextCompat.getMainExecutor(ctx))

                        previewView
                    },
                    modifier = Modifier.fillMaxSize()
                )
            }

            // Top Bar
            if (!isScanning && scanResult == null) {
                IconButton(
                    onClick = onBackClick,
                    modifier = Modifier.padding(top = 48.dp, start = 16.dp).background(Color.Black.copy(alpha = 0.5f), CircleShape)
                ) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = Color.White) }

                Text(
                    text = if (expectedFood != null) "Verify: $expectedFood" else "Align food in the center",
                    color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.align(Alignment.TopCenter).padding(top = 100.dp).background(Color.Black.copy(alpha = 0.5f), RoundedCornerShape(12.dp)).padding(horizontal = 16.dp, vertical = 8.dp)
                )
            }

            // Loading Overlay
            if (isScanning) {
                Box(modifier = Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.8f)), contentAlignment = Alignment.Center) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        val composition by rememberLottieComposition(LottieCompositionSpec.Url("https://lottie.host/801a2f64-92dc-46d2-990a-6e5fb6538bfa/5U2z04oH2o.json"))
                        val progress by animateLottieCompositionAsState(composition, iterations = LottieConstants.IterateForever)
                        LottieAnimation(composition = composition, progress = { progress }, modifier = Modifier.size(180.dp))
                        Spacer(modifier = Modifier.height(16.dp))
                        Text("AI Analyzing Meal...", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Color.White)
                        Spacer(modifier = Modifier.height(8.dp))
                        Text("Extracting calories and macros", fontSize = 14.sp, color = Color.LightGray)
                    }
                }
            }

            // Camera Button
            if (scanResult == null && !isScanning) {
                Box(modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(bottom = 60.dp), contentAlignment = Alignment.Center) {
                    Box(
                        modifier = Modifier.size(80.dp).border(4.dp, Color.White, CircleShape).padding(8.dp).clip(CircleShape)
                            .background(Brush.linearGradient(listOf(BrandYellow, BrandOrange)))
                            .clickable {
                                if (userId == -1) return@clickable
                                triggerVibration(50L)
                                isScanning = true

                                val photoFile = File(context.cacheDir, "scan_${System.currentTimeMillis()}.jpg")
                                val outputOptions = ImageCapture.OutputFileOptions.Builder(photoFile).build()

                                imageCapture.takePicture(outputOptions, ContextCompat.getMainExecutor(context), object : ImageCapture.OnImageSavedCallback {
                                    override fun onImageSaved(outputFileResults: ImageCapture.OutputFileResults) {
                                        capturedImageUri = Uri.fromFile(photoFile)

                                        val requestBody = photoFile.asRequestBody("image/jpeg".toMediaTypeOrNull())
                                        val imagePart = MultipartBody.Part.createFormData("image", photoFile.name, requestBody)
                                        val userIdPart = userId.toString().toRequestBody("text/plain".toMediaTypeOrNull())

                                        // PHASE 32: Pass the expectedFood so the backend can run Strict Auditing!
                                        val expectedFoodPart = expectedFood?.toRequestBody("text/plain".toMediaTypeOrNull())

                                        // FIX: Pass devOffset to the API! This solves the Argument Type Mismatch error!
                                        val devOffset = sharedPrefs.getInt("DEV_TIME_OFFSET", 0)
                                        val devOffsetPart = devOffset.toString().toRequestBody("text/plain".toMediaTypeOrNull())

                                        coroutineScope.launch {
                                            try {
                                                // FIX: Added devOffsetPart as the 3rd parameter to match ApiService.kt
                                                val response = RetrofitClient.api.analyzeFood(userIdPart, expectedFoodPart, devOffsetPart, imagePart)

                                                if (response.isSuccessful && response.body()?.status == "success") {
                                                    triggerVibration(100L)
                                                    scanResult = response.body()
                                                } else {
                                                    // Strict Error Catching!
                                                    val errorString = response.errorBody()?.string() ?: ""
                                                    if (errorString.contains("mismatch")) {
                                                        Toast.makeText(context, "Verification Failed: This is not your scheduled meal!", Toast.LENGTH_LONG).show()
                                                    } else {
                                                        Toast.makeText(context, "Image is not clear, please retake.", Toast.LENGTH_LONG).show()
                                                    }
                                                    capturedImageUri = null
                                                }
                                            } catch (e: Exception) {
                                                capturedImageUri = null
                                                Toast.makeText(context, "Network Error", Toast.LENGTH_SHORT).show()
                                            } finally {
                                                isScanning = false
                                            }
                                        }
                                    }
                                    override fun onError(exception: ImageCaptureException) {
                                        isScanning = false
                                        Toast.makeText(context, "Camera Error.", Toast.LENGTH_SHORT).show()
                                    }
                                })
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.PhotoCamera, contentDescription = "Scan", tint = Color.White, modifier = Modifier.size(32.dp))
                    }
                }
            }

            // Results Bottom Sheet
            AnimatedVisibility(
                visible = scanResult != null,
                enter = slideInVertically(initialOffsetY = { it }) + fadeIn(), exit = slideOutVertically(targetOffsetY = { it }) + fadeOut(), modifier = Modifier.align(Alignment.BottomCenter)
            ) {
                scanResult?.let { result ->
                    Surface(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(topStart = 32.dp, topEnd = 32.dp), color = Color.White) {
                        Column(modifier = Modifier.padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {

                            Text("Identified: ${result.food_name}", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary, textAlign = TextAlign.Center)
                            Text("${result.calories} kcal estimated", fontSize = 16.sp, color = Color.Gray)
                            Spacer(modifier = Modifier.height(24.dp))

                            // PREMIUM PIE CHART UI
                            val prot = result.protein_g ?: 0f
                            val carb = result.carbs_g ?: 0f
                            val fat = result.fats_g ?: 0f
                            val total = (prot + carb + fat).coerceAtLeast(1f) // Prevent div by zero

                            val protAngle = (prot / total) * 360f
                            val carbAngle = (carb / total) * 360f
                            val fatAngle = (fat / total) * 360f

                            Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceEvenly) {
                                Box(modifier = Modifier.size(80.dp), contentAlignment = Alignment.Center) {
                                    Canvas(modifier = Modifier.size(80.dp)) {
                                        drawArc(color = Color(0xFFEF5350), startAngle = -90f, sweepAngle = protAngle, useCenter = false, style = Stroke(16f, cap = StrokeCap.Round))
                                        drawArc(color = Color(0xFF42A5F5), startAngle = -90f + protAngle, sweepAngle = carbAngle, useCenter = false, style = Stroke(16f, cap = StrokeCap.Round))
                                        drawArc(color = Color(0xFFFFCA28), startAngle = -90f + protAngle + carbAngle, sweepAngle = fatAngle, useCenter = false, style = Stroke(16f, cap = StrokeCap.Round))
                                    }
                                }
                                Column {
                                    Row(verticalAlignment = Alignment.CenterVertically) { Box(Modifier.size(10.dp).background(Color(0xFFEF5350), CircleShape)); Spacer(Modifier.width(8.dp)); Text("Protein: ${prot.toInt()}g", fontSize = 12.sp, color = Color.DarkGray) }
                                    Spacer(Modifier.height(8.dp))
                                    Row(verticalAlignment = Alignment.CenterVertically) { Box(Modifier.size(10.dp).background(Color(0xFF42A5F5), CircleShape)); Spacer(Modifier.width(8.dp)); Text("Carbs: ${carb.toInt()}g", fontSize = 12.sp, color = Color.DarkGray) }
                                    Spacer(Modifier.height(8.dp))
                                    Row(verticalAlignment = Alignment.CenterVertically) { Box(Modifier.size(10.dp).background(Color(0xFFFFCA28), CircleShape)); Spacer(Modifier.width(8.dp)); Text("Fats: ${fat.toInt()}g", fontSize = 12.sp, color = Color.DarkGray) }
                                }
                            }

                            Spacer(modifier = Modifier.height(24.dp))

                            // PHASE 32: PREMIUM DROPDOWN MENU
                            Surface(
                                modifier = Modifier.fillMaxWidth().clickable { if (expectedMealType == null) expanded = true },
                                shape = RoundedCornerShape(16.dp),
                                color = Color.White,
                                border = BorderStroke(1.dp, Color(0xFFEEEEEE)),
                                shadowElevation = 4.dp
                            ) {
                                Row(modifier = Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Box(modifier = Modifier.size(36.dp).background(Color(0xFFFFF3E0), RoundedCornerShape(8.dp)), contentAlignment = Alignment.Center) {
                                        Icon(Icons.Default.RestaurantMenu, contentDescription = null, tint = BrandOrange, modifier = Modifier.size(20.dp))
                                    }
                                    Spacer(modifier = Modifier.width(16.dp))
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("Meal Category", fontSize = 12.sp, color = Color.Gray)
                                        Text(selectedMealType, fontWeight = FontWeight.Bold, color = TextPrimary, fontSize = 16.sp)
                                    }
                                    if (expectedMealType == null) {
                                        Icon(Icons.Default.ArrowDropDown, contentDescription = "Select", tint = Color.Gray)
                                    } else {
                                        Icon(Icons.Default.Lock, contentDescription = "Locked", tint = Color.LightGray, modifier = Modifier.size(16.dp))
                                    }
                                }

                                DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                                    mealTypes.forEach { selection ->
                                        DropdownMenuItem(text = { Text(selection) }, onClick = { selectedMealType = selection; expanded = false })
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(32.dp))

                            // ACTION BUTTONS
                            Button(
                                onClick = {
                                    isSaving = true
                                    coroutineScope.launch {
                                        val req = LogMealRequest(userId, result.food_name ?: "Unknown", result.calories ?: 0, prot, carb, fat, selectedMealType)
                                        val res = RetrofitClient.api.logMeal(req)
                                        if (res.isSuccessful) {
                                            // PHASE 32: SMART SYNC LOGIC
                                            // FIX: Apply Time Machine offset so the green tick shows up on the correct simulated day!
                                            val devOffset = sharedPrefs.getInt("DEV_TIME_OFFSET", 0)
                                            val cal = Calendar.getInstance()
                                            cal.add(Calendar.DAY_OF_YEAR, devOffset)
                                            val todayKey = SimpleDateFormat("yyyyMMdd", Locale.getDefault()).format(cal.time)

                                            if (expectedFood != null) {
                                                // 1. Strict Auditor Success -> Check off the AI Meal!
                                                sharedPrefs.edit().putBoolean("MEAL_COMPLETED_${todayKey}_$expectedFood", true).apply()
                                            } else if (selectedMealType != "Snack") {
                                                // 2. Free Scanner Success -> Save as an Extra for NutritionScreen to append/replace!
                                                val extraKey = "SCANNED_EXTRA_${todayKey}_$selectedMealType"
                                                val existing = sharedPrefs.getString(extraKey, "")
                                                val newExtra = result.food_name ?: "Unknown"
                                                val updated = if (existing.isNullOrEmpty()) newExtra else "$existing + $newExtra"
                                                sharedPrefs.edit().putString(extraKey, updated).apply()
                                            }

                                            // PHASE 40 FIX: Local Macro Accumulator! Instantly updates your Pie Chart.
                                            val currentCals = sharedPrefs.getFloat("LOCAL_MACRO_CALS_$todayKey", 0f)
                                            val currentPro = sharedPrefs.getFloat("LOCAL_MACRO_PRO_$todayKey", 0f)
                                            val currentCarb = sharedPrefs.getFloat("LOCAL_MACRO_CARB_$todayKey", 0f)
                                            val currentFat = sharedPrefs.getFloat("LOCAL_MACRO_FAT_$todayKey", 0f)

                                            sharedPrefs.edit()
                                                .putFloat("LOCAL_MACRO_CALS_$todayKey", currentCals + (result.calories?.toFloat() ?: 0f))
                                                .putFloat("LOCAL_MACRO_PRO_$todayKey", currentPro + prot)
                                                .putFloat("LOCAL_MACRO_CARB_$todayKey", currentCarb + carb)
                                                .putFloat("LOCAL_MACRO_FAT_$todayKey", currentFat + fat)
                                                .apply()

                                            Toast.makeText(context, "Logged to Diary!", Toast.LENGTH_SHORT).show()
                                            onBackClick() // Pop back directly
                                        }
                                        isSaving = false
                                    }
                                },
                                modifier = Modifier.fillMaxWidth().height(50.dp), colors = ButtonDefaults.buttonColors(containerColor = BrandOrange), shape = RoundedCornerShape(16.dp), enabled = !isSaving
                            ) {
                                if (isSaving) CircularProgressIndicator(color = Color.White, modifier = Modifier.size(24.dp))
                                else Text("Log to Diary", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = Color.White)
                            }

                            Spacer(modifier = Modifier.height(12.dp))

                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                                TextButton(onClick = {
                                    scanResult = null
                                    capturedImageUri = null // Unfreeze camera!
                                }) {
                                    Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text("Rescan", color = Color.Gray, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                                }
                                TextButton(onClick = onBackClick) {
                                    Text("Cancel", color = Color.Red, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}