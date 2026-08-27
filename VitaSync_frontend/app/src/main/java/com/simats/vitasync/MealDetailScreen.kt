package com.simats.vitasync

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.util.Log
import android.view.ViewGroup
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.*
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.navigation.NavController
import coil.compose.AsyncImage
import com.airbnb.lottie.compose.*
import com.simats.vitasync.service.RetrofitClient
import com.simats.vitasync.ui.theme.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.io.FileOutputStream

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MealDetailScreen(navController: NavController, mealName: String, mealDesc: String, mealCals: String) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val sharedPrefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)
    val userId = sharedPrefs.getInt("USER_ID", -1)
    val coroutineScope = rememberCoroutineScope()

    var isVerifying by remember { mutableStateOf(false) }
    var showConfetti by remember { mutableStateOf(false) }
    var verificationResult by remember { mutableStateOf<String?>(null) }
    var hasCameraPermission by remember { mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) }

    // CameraX States
    val cameraProviderFuture = remember { ProcessCameraProvider.getInstance(context) }
    var imageCapture by remember { mutableStateOf<ImageCapture?>(null) }
    var cameraControl by remember { mutableStateOf<CameraControl?>(null) }
    var isFlashOn by remember { mutableStateOf(false) }
    var capturedImageUri by remember { mutableStateOf<Uri?>(null) } // NEW: Holds the frozen image!

    // Permission Launcher
    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        hasCameraPermission = granted
    }

    // Request permission immediately if not granted
    LaunchedEffect(Unit) {
        if (!hasCameraPermission) permissionLauncher.launch(Manifest.permission.CAMERA)
    }

    // Core Verification Logic
    // Core Verification Logic
    fun verifyImageFile(file: File) {
        if (userId == -1) return
        isVerifying = true
        coroutineScope.launch {
            try {
                val requestFile = file.asRequestBody("image/*".toMediaTypeOrNull())
                val imagePart = MultipartBody.Part.createFormData("image", file.name, requestFile)
                val userIdReq = userId.toString().toRequestBody("text/plain".toMediaTypeOrNull())

                // NEW: Send the prescribed meal name to the AI Auditor
                val expectedFoodReq = mealName.toRequestBody("text/plain".toMediaTypeOrNull())

                // FIX: Grab the Time Machine offset to match the new ApiService contract!
                val devOffset = sharedPrefs.getInt("DEV_TIME_OFFSET", 0)
                val devOffsetReq = devOffset.toString().toRequestBody("text/plain".toMediaTypeOrNull())

                // FIX: Added devOffsetReq as the 3rd parameter
                val response = RetrofitClient.api.analyzeFood(userIdReq, expectedFoodReq, devOffsetReq, imagePart)

                if (response.isSuccessful && response.body()?.status == "success") {
                    val aiFoodName = response.body()?.food_name ?: "Food"
                    verificationResult = "Verified: $aiFoodName logged!"

                    // FIXED: Save the completion flag so NutritionScreen UI updates instantly!
                    sharedPrefs.edit().putBoolean("MEAL_COMPLETED_$mealName", true).apply()

                    showConfetti = true
                } else {
                    val errorBody = response.errorBody()?.string() ?: ""
                    if (response.code() == 400 && errorBody.contains("mismatch")) {
                        verificationResult = "Mismatch: This does not look like your prescribed menu item. Calories not logged."
                    } else {
                        verificationResult = "AI could not verify this meal. Please ensure good lighting."
                    }
                    capturedImageUri = null // Unfreeze camera on failure so they can try again
                    Toast.makeText(context, "Verification Failed", Toast.LENGTH_SHORT).show()
                }
            } catch (e: Exception) {
                verificationResult = "Network Error during verification."
                capturedImageUri = null // Unfreeze camera on failure
            } finally {
                isVerifying = false
            }
        }
    }

    // Gallery Fallback Launcher
    val galleryLauncher = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
        if (uri != null) {
            capturedImageUri = uri // Freeze UI with the selected gallery image
            val inputStream = context.contentResolver.openInputStream(uri)
            val file = File(context.cacheDir, "gallery_meal_verify.jpg")
            val outputStream = FileOutputStream(file)
            inputStream?.copyTo(outputStream)
            inputStream?.close()
            outputStream.close()
            verifyImageFile(file)
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Meal Verification", fontWeight = FontWeight.Bold) },
                navigationIcon = {
                    IconButton(onClick = { navController.popBackStack() }) { Icon(Icons.Default.ArrowBack, contentDescription = "Back") }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color(0xFFFAFAFA))
            )
        },
        containerColor = Color(0xFFFAFAFA)
    ) { innerPadding ->
        Column(
            modifier = Modifier.fillMaxSize().padding(innerPadding).padding(horizontal = 24.dp, vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Header Info
            Text(mealName, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary, textAlign = TextAlign.Center)
            Spacer(modifier = Modifier.height(8.dp))
            Surface(color = Color(0xFFE8F5E9), shape = RoundedCornerShape(8.dp)) {
                Text(mealCals, color = Color(0xFF2E7D32), fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp))
            }
            Spacer(modifier = Modifier.height(16.dp))

            Text("AI Doctor Instructions:", fontWeight = FontWeight.Bold, color = BrandOrange, fontSize = 14.sp)
            Spacer(modifier = Modifier.height(4.dp))
            Text(mealDesc, color = Color.DarkGray, lineHeight = 20.sp, fontSize = 14.sp, textAlign = TextAlign.Center)

            Spacer(modifier = Modifier.height(24.dp))

            // --- LIVE CAMERAX VIEWPORT OR FROZEN CAPTURE ---
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
                    .clip(RoundedCornerShape(24.dp))
                    .background(Color.Black)
            ) {
                if (hasCameraPermission) {
                    if (capturedImageUri != null) {
                        // FREEZE FRAME UX: Show the snapped photo while AI verifies
                        AsyncImage(
                            model = capturedImageUri,
                            contentDescription = "Captured Frame",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize()
                        )
                    } else {
                        // LIVE CAMERA
                        AndroidView(
                            factory = { ctx ->
                                val previewView = PreviewView(ctx).apply {
                                    layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                                    scaleType = PreviewView.ScaleType.FILL_CENTER
                                }

                                val executor = ContextCompat.getMainExecutor(ctx)
                                cameraProviderFuture.addListener({
                                    val cameraProvider = cameraProviderFuture.get()
                                    val preview = Preview.Builder().build().also {
                                        it.setSurfaceProvider(previewView.surfaceProvider)
                                    }

                                    imageCapture = ImageCapture.Builder()
                                        .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
                                        .build()

                                    val cameraSelector = CameraSelector.DEFAULT_BACK_CAMERA

                                    try {
                                        cameraProvider.unbindAll()
                                        val camera = cameraProvider.bindToLifecycle(lifecycleOwner, cameraSelector, preview, imageCapture)
                                        cameraControl = camera.cameraControl
                                    } catch (exc: Exception) {
                                        Log.e("CameraX", "Use case binding failed", exc)
                                    }
                                }, executor)

                                previewView
                            },
                            modifier = Modifier.fillMaxSize()
                        )
                    }

                    // Overlays (Hide if verifying so it looks clean)
                    if (!isVerifying) {
                        // Flashlight Toggle
                        Box(
                            modifier = Modifier.align(Alignment.TopEnd).padding(16.dp).size(48.dp).clip(CircleShape).background(Color(0x80000000)).clickable {
                                isFlashOn = !isFlashOn
                                cameraControl?.enableTorch(isFlashOn)
                            },
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(if (isFlashOn) Icons.Default.FlashlightOn else Icons.Default.FlashlightOff, contentDescription = "Flash", tint = Color.White)
                        }

                        // Gallery Fallback
                        Box(
                            modifier = Modifier.align(Alignment.TopStart).padding(16.dp).size(48.dp).clip(CircleShape).background(Color(0x80000000)).clickable { galleryLauncher.launch("image/*") },
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Default.PhotoLibrary, contentDescription = "Gallery", tint = Color.White)
                        }
                    }

                    // Verification Overlay Text
                    if (verificationResult != null) {
                        Box(
                            modifier = Modifier.align(Alignment.Center).background(Color(0xCC000000), RoundedCornerShape(12.dp)).padding(16.dp)
                        ) {
                            Text(verificationResult!!, color = if (verificationResult?.contains("Verified") == true) Color(0xFF4CAF50) else Color.Red, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                        }
                    }

                    // Loading Spinner Overlay
                    if (isVerifying) {
                        Box(
                            modifier = Modifier.fillMaxSize().background(Color(0x80000000)),
                            contentAlignment = Alignment.Center
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                CircularProgressIndicator(color = BrandOrange, strokeWidth = 4.dp)
                                Spacer(modifier = Modifier.height(16.dp))
                                Text("AI Verifying Meal...", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                            }
                        }
                    }

                } else {
                    // Fallback if permission denied
                    Column(modifier = Modifier.align(Alignment.Center), horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(Icons.Default.VideocamOff, contentDescription = null, tint = Color.White, modifier = Modifier.size(48.dp))
                        Spacer(modifier = Modifier.height(12.dp))
                        Text("Camera Permission Required", color = Color.White)
                        Spacer(modifier = Modifier.height(12.dp))
                        Button(onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) }) {
                            Text("Grant Permission")
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(24.dp))

            // The Core Capture Button
            Button(
                onClick = {
                    if (isVerifying || imageCapture == null) return@Button

                    val photoFile = File(context.cacheDir, "live_meal_verify.jpg")
                    val outputOptions = ImageCapture.OutputFileOptions.Builder(photoFile).build()

                    imageCapture!!.takePicture(
                        outputOptions,
                        ContextCompat.getMainExecutor(context),
                        object : ImageCapture.OnImageSavedCallback {
                            override fun onImageSaved(output: ImageCapture.OutputFileResults) {
                                // Turn off flash immediately after capture
                                if (isFlashOn) {
                                    isFlashOn = false
                                    cameraControl?.enableTorch(false)
                                }
                                capturedImageUri = Uri.fromFile(photoFile) // FREEZE THE FRAME!
                                verifyImageFile(photoFile)
                            }
                            override fun onError(exc: ImageCaptureException) {
                                Toast.makeText(context, "Photo capture failed.", Toast.LENGTH_SHORT).show()
                            }
                        }
                    )
                },
                modifier = Modifier.fillMaxWidth().height(60.dp),
                colors = ButtonDefaults.buttonColors(containerColor = BrandOrange),
                shape = RoundedCornerShape(20.dp),
                enabled = !isVerifying && hasCameraPermission
            ) {
                Icon(Icons.Default.Camera, contentDescription = null, tint = Color.White)
                Spacer(modifier = Modifier.width(12.dp))
                Text("Capture & Verify", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Color.White)
            }
            Spacer(modifier = Modifier.height(12.dp))
        }

        // Gamified Confetti Verification
        if (showConfetti) {
            val composition by rememberLottieComposition(LottieCompositionSpec.Url("https://lottie.host/29e7019e-e819-4cb5-9856-11f26f28cf69/oFqA8V33Fk.json"))
            LottieAnimation(
                composition = composition,
                iterations = 1,
                modifier = Modifier.fillMaxSize(),
                alignment = Alignment.TopCenter
            )
            LaunchedEffect(Unit) {
                delay(3500)
                showConfetti = false
                navController.popBackStack() // Auto go back to dashboard!
            }
        }
    }
}