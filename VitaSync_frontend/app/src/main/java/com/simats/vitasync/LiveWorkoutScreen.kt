package com.simats.vitasync

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.speech.tts.TextToSpeech
import android.util.Size
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.*
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.pose.Pose
import com.google.mlkit.vision.pose.PoseDetection
import com.google.mlkit.vision.pose.PoseLandmark
import com.google.mlkit.vision.pose.defaults.PoseDetectorOptions
import com.simats.vitasync.apidata.LogWorkoutRequest
import com.simats.vitasync.service.RetrofitClient
import com.simats.vitasync.ui.theme.BrandOrange
import com.simats.vitasync.ui.theme.BrandYellow
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.atan2

@Composable
fun LiveWorkoutScreen(onEndSession: () -> Unit) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val sharedPrefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)
    val coroutineScope = rememberCoroutineScope()

    // FIX: Apply Time Machine offset to the Live Workout so local reps save to the right day!
    // Using explicit java.util.Calendar to prevent the "Unresolved reference" error!
    val devOffset = sharedPrefs.getInt("DEV_TIME_OFFSET", 0)
    val cal = java.util.Calendar.getInstance()
    cal.add(java.util.Calendar.DAY_OF_YEAR, devOffset)
    val todayKey = SimpleDateFormat("yyyyMMdd", Locale.getDefault()).format(cal.time)

    val userId = sharedPrefs.getInt("USER_ID", -1)

    // Fetch Target Reps & Partial Progress
    val initialTargetReps = sharedPrefs.getInt("TARGET_REPS", 30)
    var remainingReps by remember { mutableStateOf(sharedPrefs.getInt("REMAINING_REPS_$todayKey", initialTargetReps)) }
    var activeTimeSeconds by remember { mutableStateOf(sharedPrefs.getInt("ACTIVE_SECONDS_$todayKey", 0)) }

    val tfLiteHelper = remember { TFLiteHelper(context) }

    // TTS Voice Coach
    var tts: TextToSpeech? by remember { mutableStateOf(null) }
    DisposableEffect(Unit) {
        tts = TextToSpeech(context) { status ->
            if (status == TextToSpeech.SUCCESS) tts?.language = Locale.US
        }
        onDispose {
            tts?.stop()
            tts?.shutdown()
            tfLiteHelper.close()
        }
    }

    var detectedPose by remember { mutableStateOf<Pose?>(null) }
    var frameWidth by remember { mutableStateOf(480) }
    var frameHeight by remember { mutableStateOf(640) }

    // Force the camera to look for the SPECIFIC exercise!
    val expectedExercise = sharedPrefs.getString("EXPECTED_EXERCISE_$todayKey", "squats") ?: "squats"
    var currentExercise by remember { mutableStateOf(expectedExercise) }

    // Core Logic States
    var isTrackingActive by remember { mutableStateOf(false) }

    // PHASE 38 FIX: Timer Effect double-saves to the permanent HOME ledger!
    LaunchedEffect(isTrackingActive) {
        while (isTrackingActive && remainingReps > 0) {
            delay(1000)
            activeTimeSeconds++
            val currentHomeSeconds = sharedPrefs.getInt("HOME_ACTIVE_SECONDS_$todayKey", 0)

            sharedPrefs.edit()
                .putInt("ACTIVE_SECONDS_$todayKey", activeTimeSeconds) // Volatile Goal Ledger
                .putInt("HOME_ACTIVE_SECONDS_$todayKey", currentHomeSeconds + 1) // Permanent Daily Ledger
                .apply()
        }
    }

    // Universal Anti-Jitter, Form Variables, & Memory Engine
    var isRepMidway by remember { mutableStateOf(false) }
    var midRepExercise by remember { mutableStateOf("") } // Remembers what exercise we started!
    var lastRepTime by remember { mutableStateOf(0L) }
    var formFeedback by remember { mutableStateOf("Align body in frame") }

    var hasCameraPermission by remember { mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) }
    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { hasCameraPermission = it }

    LaunchedEffect(Unit) {
        if (!hasCameraPermission) permissionLauncher.launch(Manifest.permission.CAMERA)
    }

    Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
        if (hasCameraPermission) {
            AndroidView(
                factory = { ctx ->
                    val previewView = PreviewView(ctx).apply {
                        implementationMode = PreviewView.ImplementationMode.COMPATIBLE
                        scaleType = PreviewView.ScaleType.FILL_CENTER
                    }
                    val cameraExecutor = Executors.newSingleThreadExecutor()
                    val cameraProviderFuture = ProcessCameraProvider.getInstance(ctx)

                    cameraProviderFuture.addListener({
                        val cameraProvider = cameraProviderFuture.get()
                        val preview = Preview.Builder().build().also {
                            it.setSurfaceProvider(previewView.surfaceProvider)
                        }

                        val imageAnalyzer = ImageAnalysis.Builder()
                            .setTargetResolution(Size(480, 640))
                            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                            .build()
                            .also {
                                it.setAnalyzer(cameraExecutor, PoseAnalyzer { pose, width, height ->
                                    detectedPose = pose
                                    frameWidth = width
                                    frameHeight = height
                                })
                            }

                        val cameraSelector = CameraSelector.DEFAULT_FRONT_CAMERA

                        try {
                            cameraProvider.unbindAll()
                            cameraProvider.bindToLifecycle(lifecycleOwner, cameraSelector, preview, imageAnalyzer)
                        } catch (e: Exception) {
                            e.printStackTrace()
                        }
                    }, ContextCompat.getMainExecutor(ctx))
                    previewView
                },
                modifier = Modifier.fillMaxSize()
            )

            // AI Processing Canvas
            detectedPose?.let { pose ->

                val leftShoulder = getAngle(pose.getPoseLandmark(PoseLandmark.LEFT_ELBOW), pose.getPoseLandmark(PoseLandmark.LEFT_SHOULDER), pose.getPoseLandmark(PoseLandmark.LEFT_HIP))
                val rightShoulder = getAngle(pose.getPoseLandmark(PoseLandmark.RIGHT_ELBOW), pose.getPoseLandmark(PoseLandmark.RIGHT_SHOULDER), pose.getPoseLandmark(PoseLandmark.RIGHT_HIP))
                val leftElbow = getAngle(pose.getPoseLandmark(PoseLandmark.LEFT_WRIST), pose.getPoseLandmark(PoseLandmark.LEFT_ELBOW), pose.getPoseLandmark(PoseLandmark.LEFT_SHOULDER))
                val rightElbow = getAngle(pose.getPoseLandmark(PoseLandmark.RIGHT_WRIST), pose.getPoseLandmark(PoseLandmark.RIGHT_ELBOW), pose.getPoseLandmark(PoseLandmark.RIGHT_SHOULDER))
                val leftHip = getAngle(pose.getPoseLandmark(PoseLandmark.LEFT_SHOULDER), pose.getPoseLandmark(PoseLandmark.LEFT_HIP), pose.getPoseLandmark(PoseLandmark.LEFT_KNEE))
                val rightHip = getAngle(pose.getPoseLandmark(PoseLandmark.RIGHT_SHOULDER), pose.getPoseLandmark(PoseLandmark.RIGHT_HIP), pose.getPoseLandmark(PoseLandmark.RIGHT_KNEE))
                val leftKnee = getAngle(pose.getPoseLandmark(PoseLandmark.LEFT_HIP), pose.getPoseLandmark(PoseLandmark.LEFT_KNEE), pose.getPoseLandmark(PoseLandmark.LEFT_ANKLE))
                val rightKnee = getAngle(pose.getPoseLandmark(PoseLandmark.RIGHT_HIP), pose.getPoseLandmark(PoseLandmark.RIGHT_KNEE), pose.getPoseLandmark(PoseLandmark.RIGHT_ANKLE))

                val anglesArray = floatArrayOf(
                    leftShoulder.toFloat(), rightShoulder.toFloat(),
                    leftElbow.toFloat(), rightElbow.toFloat(),
                    leftHip.toFloat(), rightHip.toFloat(),
                    leftKnee.toFloat(), rightKnee.toFloat()
                )

                // Only classify and count if START button was pressed AND body is visible!
                if (isTrackingActive && remainingReps > 0) {

                    // Strict Visibility Gate
                    val lHipV = pose.getPoseLandmark(PoseLandmark.LEFT_HIP)?.inFrameLikelihood ?: 0f
                    val rHipV = pose.getPoseLandmark(PoseLandmark.RIGHT_HIP)?.inFrameLikelihood ?: 0f
                    val bodyVisible = lHipV > 0.5f || rHipV > 0.5f

                    if (bodyVisible) {
                        currentExercise = expectedExercise.replace("_", " ").uppercase()

                        val avgKneeAngle = (leftKnee + rightKnee) / 2.0
                        val avgElbowAngle = (leftElbow + rightElbow) / 2.0
                        val avgShoulderAngle = (leftShoulder + rightShoulder) / 2.0
                        val avgHipAngle = (leftHip + rightHip) / 2.0

                        var repTriggered = false

                        // Strict mathematical tracking based ONLY on the expected exercise!
                        if (!isRepMidway) {
                            when (expectedExercise) {
                                "squats" -> {
                                    if (avgKneeAngle < 100.0) { isRepMidway = true; formFeedback = "Good depth! Now stand up." }
                                    else { formFeedback = "Go deeper! Hips below knees." }
                                }
                                "push-ups" -> {
                                    if (avgElbowAngle < 90.0 && avgHipAngle > 140.0) { isRepMidway = true; formFeedback = "Good depth! Push up." }
                                    else if (avgHipAngle <= 140.0) { formFeedback = "Keep your back straight!" }
                                    else { formFeedback = "Lower your chest more." }
                                }
                                "pull-ups" -> {
                                    if (avgElbowAngle < 70.0) { isRepMidway = true; formFeedback = "Chin over bar! Lower down." }
                                    else { formFeedback = "Pull higher!" }
                                }
                                "jumping_jacks" -> {
                                    // Arms up, legs apart
                                    if (avgShoulderAngle > 140.0) { isRepMidway = true; formFeedback = "Good! Now return to start." }
                                    else { formFeedback = "Bring arms higher!" }
                                }
                                "russian_twists" -> {
                                    if (avgHipAngle in 50.0..130.0 && abs(leftShoulder - rightShoulder) > 25.0) { isRepMidway = true; formFeedback = "Good twist! Now the other side." }
                                    else { formFeedback = "Twist your shoulders more!" }
                                }
                                else -> { formFeedback = "Follow the prescribed motion." }
                            }
                        }

                        if (isRepMidway) {
                            when (expectedExercise) {
                                "squats" -> if (avgKneeAngle > 160.0) repTriggered = true
                                "push-ups" -> if (avgElbowAngle > 150.0) repTriggered = true
                                "pull-ups" -> if (avgElbowAngle > 150.0) repTriggered = true
                                "jumping_jacks" -> if (avgShoulderAngle < 60.0) repTriggered = true
                                "russian_twists" -> if (abs(leftShoulder - rightShoulder) < 15.0) repTriggered = true
                            }
                        }

                        if (repTriggered) {
                            val currentTime = System.currentTimeMillis()
                            if (currentTime - lastRepTime > 1200) { // 1.2 second strict cooldown
                                remainingReps-- // COUNT DOWN!
                                sharedPrefs.edit().putInt("REMAINING_REPS_$todayKey", remainingReps).apply() // SAVE PARTIAL PROGRESS

                                isRepMidway = false
                                midRepExercise = ""
                                lastRepTime = currentTime

                                val completedRep = initialTargetReps - remainingReps
                                tts?.speak(completedRep.toString(), TextToSpeech.QUEUE_FLUSH, null, null)

                                if (remainingReps == 0) {
                                    isTrackingActive = false
                                    tts?.speak("Goal Achieved! Great job.", TextToSpeech.QUEUE_ADD, null, null)
                                }
                            } else {
                                isRepMidway = false
                                midRepExercise = ""
                            }
                        }
                    } else {
                        currentExercise = "Waiting..."
                        formFeedback = "Step back! Body not fully visible."
                        isRepMidway = false
                        midRepExercise = ""
                    }
                } else if (remainingReps == 0) {
                    currentExercise = "Goal Achieved!"
                    formFeedback = "Session Complete!"
                }

                // --- DRAW THE SKELETON ---
                Canvas(modifier = Modifier.fillMaxSize()) {
                    val strokeWidth = 12f
                    val drawColor = if (!isTrackingActive || remainingReps == 0) Color.White else BrandOrange

                    val isPortrait = size.height > size.width
                    val actualWidth = if (isPortrait && frameWidth > frameHeight) frameHeight else frameWidth
                    val actualHeight = if (isPortrait && frameWidth > frameHeight) frameWidth else frameHeight

                    val scaleX = size.width / actualWidth.toFloat()
                    val scaleY = size.height / actualHeight.toFloat()

                    fun drawBone(startPart: Int, endPart: Int) {
                        val startLandmark = pose.getPoseLandmark(startPart)
                        val endLandmark = pose.getPoseLandmark(endPart)

                        if (startLandmark != null && endLandmark != null &&
                            startLandmark.inFrameLikelihood > 0.3f && endLandmark.inFrameLikelihood > 0.3f) {

                            val startX = size.width - (startLandmark.position.x * scaleX)
                            val startY = startLandmark.position.y * scaleY
                            val endX = size.width - (endLandmark.position.x * scaleX)
                            val endY = endLandmark.position.y * scaleY

                            drawLine(color = drawColor, start = Offset(startX, startY), end = Offset(endX, endY), strokeWidth = strokeWidth, cap = StrokeCap.Round)
                        }
                    }

                    drawBone(PoseLandmark.LEFT_SHOULDER, PoseLandmark.LEFT_ELBOW)
                    drawBone(PoseLandmark.LEFT_ELBOW, PoseLandmark.LEFT_WRIST)
                    drawBone(PoseLandmark.RIGHT_SHOULDER, PoseLandmark.RIGHT_ELBOW)
                    drawBone(PoseLandmark.RIGHT_ELBOW, PoseLandmark.RIGHT_WRIST)

                    drawBone(PoseLandmark.LEFT_SHOULDER, PoseLandmark.RIGHT_SHOULDER)
                    drawBone(PoseLandmark.LEFT_SHOULDER, PoseLandmark.LEFT_HIP)
                    drawBone(PoseLandmark.RIGHT_SHOULDER, PoseLandmark.RIGHT_HIP)
                    drawBone(PoseLandmark.LEFT_HIP, PoseLandmark.RIGHT_HIP)

                    drawBone(PoseLandmark.LEFT_HIP, PoseLandmark.LEFT_KNEE)
                    drawBone(PoseLandmark.LEFT_KNEE, PoseLandmark.LEFT_ANKLE)
                    drawBone(PoseLandmark.RIGHT_HIP, PoseLandmark.RIGHT_KNEE)
                    drawBone(PoseLandmark.RIGHT_KNEE, PoseLandmark.RIGHT_ANKLE)
                }
            }
        }

        // Top UI Overlay
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 48.dp, start = 24.dp, end = 24.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(
                onClick = {
                    // NEW: Save partial progress to Database BEFORE exiting!
                    val partialCals = ((activeTimeSeconds / 60.0) * 8.0).toInt()
                    if (partialCals > 0) {

                        // Save local memory for partials
                        val homeTotalSeconds = sharedPrefs.getInt("HOME_ACTIVE_SECONDS_$todayKey", 0)
                        val homeFinalCals = ((homeTotalSeconds / 60.0) * 8.0).toInt()

                        sharedPrefs.edit()
                            .putInt("CALORIES_BURNED_$todayKey", partialCals)
                            .putInt("HOME_CALORIES_BURNED_$todayKey", homeFinalCals)
                            .putString("EXERCISE_$todayKey", currentExercise)
                            .apply()

                        // Save to Python Database so it survives logouts!
                        coroutineScope.launch {
                            try {
                                val savedExercise = sharedPrefs.getString("EXERCISE_$todayKey", currentExercise) ?: currentExercise
                                val request = LogWorkoutRequest(userId, partialCals, activeTimeSeconds / 60, savedExercise, devOffset)
                                RetrofitClient.api.logWorkout(request)
                            } catch (e: Exception) { e.printStackTrace() }
                            onEndSession()
                        }
                    } else {
                        onEndSession()
                    }
                },
                modifier = Modifier.background(Color.Black.copy(alpha = 0.5f), CircleShape)
            ) {
                Icon(Icons.Default.Close, contentDescription = "End Session", tint = Color.White)
            }

            Column(horizontalAlignment = Alignment.End) {
                Box(
                    modifier = Modifier
                        .background(Color.Black.copy(alpha = 0.5f), RoundedCornerShape(12.dp))
                        .padding(horizontal = 16.dp, vertical = 8.dp)
                ) {
                    Text(text = "REMAINING: $remainingReps", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = if(remainingReps==0) Color(0xFF4CAF50) else BrandOrange)
                }
                Spacer(modifier = Modifier.height(8.dp))
                // Live Calorie Counter (Formula: Mins * 8)
                val liveCals = ((activeTimeSeconds / 60.0) * 8.0).toInt()
                Text(
                    text = "BURNED: $liveCals kcal",
                    color = BrandYellow, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.End,
                    modifier = Modifier.background(Color.Black.copy(alpha = 0.5f), RoundedCornerShape(8.dp)).padding(8.dp)
                )
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    text = "AI: $currentExercise\n$formFeedback",
                    color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.End,
                    modifier = Modifier.background(Color.Black.copy(alpha = 0.6f), RoundedCornerShape(8.dp)).padding(12.dp)
                )
            }
        }

        // Bottom Start/Stop Controls
        if (remainingReps > 0) {
            Button(
                onClick = {
                    isTrackingActive = !isTrackingActive
                    if (isTrackingActive) tts?.speak("Workout started.", TextToSpeech.QUEUE_FLUSH, null, null)
                    else tts?.speak("Workout paused.", TextToSpeech.QUEUE_FLUSH, null, null)
                },
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 48.dp)
                    .height(60.dp)
                    .width(200.dp),
                colors = ButtonDefaults.buttonColors(containerColor = if(isTrackingActive) Color.Red else Color.Transparent),
                contentPadding = PaddingValues(),
                shape = RoundedCornerShape(30.dp)
            ) {
                val buttonBg = if (isTrackingActive) Modifier.fillMaxSize() else Modifier.fillMaxSize().background(
                    Brush.linearGradient(listOf(BrandYellow, BrandOrange)))
                Box(modifier = buttonBg, contentAlignment = Alignment.Center) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(if (isTrackingActive) Icons.Default.Stop else Icons.Default.PlayArrow, contentDescription = null, tint = Color.White)
                        Spacer(modifier = Modifier.width(8.dp))
                        val btnText = if (isTrackingActive) "PAUSE SESSION" else if (remainingReps < initialTargetReps) "RESUME SESSION" else "START SESSION"
                        Text(btnText, fontSize = 16.sp, fontWeight = FontWeight.Bold, color = Color.White)
                    }
                }
            }
        } else {
            // Finished State - Send to DB!
            Button(
                onClick = {
                    // PHASE 38 FIX: Record to BOTH the Volatile Goal Ledger and the Permanent Home Ledger
                    val finalCals = ((activeTimeSeconds / 60.0) * 8.0).toInt()

                    val homeTotalSeconds = sharedPrefs.getInt("HOME_ACTIVE_SECONDS_$todayKey", 0)
                    val homeFinalCals = ((homeTotalSeconds / 60.0) * 8.0).toInt()

                    sharedPrefs.edit()
                        .putBoolean("COMPLETED_$todayKey", true)
                        .putInt("CALORIES_BURNED_$todayKey", finalCals) // Goal Ledger
                        .putInt("HOME_CALORIES_BURNED_$todayKey", homeFinalCals) // Permanent Home Ledger
                        .putString("EXERCISE_$todayKey", currentExercise)
                        .apply()

                    coroutineScope.launch {
                        try {
                            val savedExercise = sharedPrefs.getString("EXERCISE_$todayKey", "Workout") ?: "Workout"
                            // FIX: Inject devOffset so Python saves to the simulated date!
                            val request = LogWorkoutRequest(userId, finalCals, activeTimeSeconds / 60, savedExercise, devOffset)
                            RetrofitClient.api.logWorkout(request)
                        } catch (e: Exception) { e.printStackTrace() }
                        onEndSession()
                    }
                },
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 48.dp)
                    .height(60.dp)
                    .width(200.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF4CAF50)),
                shape = RoundedCornerShape(30.dp)
            ) {
                Text("FINISH & SAVE", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = Color.White)
            }
        }
    }
}

fun getAngle(firstPoint: PoseLandmark?, midPoint: PoseLandmark?, lastPoint: PoseLandmark?): Double {
    if (firstPoint == null || midPoint == null || lastPoint == null) return 0.0
    var result = Math.toDegrees(
        (atan2(lastPoint.position.y - midPoint.position.y, lastPoint.position.x - midPoint.position.x) -
                atan2(firstPoint.position.y - midPoint.position.y, firstPoint.position.x - midPoint.position.x)).toDouble()
    )
    result = abs(result)
    if (result > 180.0) {
        result = 360.0 - result
    }
    return result
}

@androidx.annotation.OptIn(androidx.camera.core.ExperimentalGetImage::class)
class PoseAnalyzer(private val onPoseDetected: (Pose, Int, Int) -> Unit) : ImageAnalysis.Analyzer {
    private val options = PoseDetectorOptions.Builder().setDetectorMode(PoseDetectorOptions.STREAM_MODE).build()
    private val poseDetector = PoseDetection.getClient(options)
    override fun analyze(imageProxy: ImageProxy) {
        val mediaImage = imageProxy.image
        if (mediaImage != null) {
            val image = InputImage.fromMediaImage(mediaImage, imageProxy.imageInfo.rotationDegrees)
            poseDetector.process(image)
                .addOnSuccessListener { pose -> onPoseDetected(pose, imageProxy.width, imageProxy.height) }
                .addOnFailureListener { e -> e.printStackTrace() }
                .addOnCompleteListener { imageProxy.close() }
        } else {
            imageProxy.close()
        }
    }
}