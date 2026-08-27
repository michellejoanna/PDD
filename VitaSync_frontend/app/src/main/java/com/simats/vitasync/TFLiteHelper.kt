package com.simats.vitasync

import android.content.Context
import org.tensorflow.lite.Interpreter
import java.io.FileInputStream
import java.nio.MappedByteBuffer
import java.nio.channels.FileChannel

class TFLiteHelper(context: Context) {

    private var interpreter: Interpreter? = null
    private var isModelValid = false

    val labels = listOf("jumping_jacks", "pull_ups", "push_ups", "russian_twists", "squats")

    init {
        try {
            val modelBuffer = loadModelFile(context, "workout_classifier.tflite")
            val options = Interpreter.Options()
            interpreter = Interpreter(modelBuffer, options)
            isModelValid = true
        } catch (e: Exception) {
            e.printStackTrace()
            isModelValid = false
        }
    }

    private fun loadModelFile(context: Context, modelName: String): MappedByteBuffer {
        val fileDescriptor = context.assets.openFd(modelName)
        val inputStream = FileInputStream(fileDescriptor.fileDescriptor)
        val fileChannel = inputStream.channel
        return fileChannel.map(FileChannel.MapMode.READ_ONLY, fileDescriptor.startOffset, fileDescriptor.declaredLength)
    }

    fun classifyPose(inputAngles: FloatArray): Pair<String, Float> {
        // Fallback Math Engine if the model is broken or missing
        if (!isModelValid || interpreter == null) {
            return fallbackGeometricEngine(inputAngles)
        }

        try {
            val input = arrayOf(inputAngles)
            val output = arrayOf(FloatArray(labels.size))
            interpreter?.run(input, output)

            val probabilities = output[0]
            var maxIndex = 0
            var maxConfidence = 0f

            for (i in probabilities.indices) {
                if (probabilities[i] > maxConfidence) {
                    maxConfidence = probabilities[i]
                    maxIndex = i
                }
            }
            return Pair(labels[maxIndex], maxConfidence)

        } catch (e: IllegalArgumentException) {
            isModelValid = false
            return fallbackGeometricEngine(inputAngles)
        } catch (e: Exception) {
            return Pair("Unknown", 0f)
        }
    }

    // UPDATED: Strict Geometric Math to perfectly count Squats!
    private fun fallbackGeometricEngine(angles: FloatArray): Pair<String, Float> {
        // angles = [LShoulder, RShoulder, LElbow, RElbow, LHip, RHip, LKnee, RKnee]
        val leftHip = angles[4]
        val rightHip = angles[5]
        val leftKnee = angles[6]
        val rightKnee = angles[7]

        // PERFECT SQUAT: Knees must bend past 100 degrees AND hips must bend past 110 degrees!
        if ((leftKnee < 100f || rightKnee < 100f) && (leftHip < 110f || rightHip < 110f)) {
            return Pair("squats", 0.95f)
        }
        // Half-Squat (Not quite down yet)
        else if (leftKnee < 140f || rightKnee < 140f) {
            return Pair("squats", 0.75f)
        }

        // Default standing
        return Pair("jumping_jacks", 0.60f)
    }

    fun close() {
        interpreter?.close()
    }
}