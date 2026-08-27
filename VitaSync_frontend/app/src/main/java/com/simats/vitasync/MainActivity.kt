package com.simats.vitasync

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.simats.vitasync.ui.theme.*
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            VitasyncTheme {
                Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    SplashScreen {
                        // Navigate to LoginActivity and apply Fade Transition
                        startActivity(Intent(this@MainActivity, LoginActivity::class.java))
                        @Suppress("DEPRECATION")
                        overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out)
                        finish() // Close splash screen so user can't go back to it
                    }
                }
            }
        }
    }
}

@Composable
fun SplashScreen(onTimeout: () -> Unit) {
    val scale = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        scale.animateTo(1f, spring(dampingRatio = 0.5f, stiffness = 100f))
        delay(2000)
        onTimeout()
    }

    Box(modifier = Modifier.fillMaxSize().padding(bottom = 48.dp), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Box(
                modifier = Modifier
                    .size(100.dp)
                    .scale(scale.value)
                    .shadow(20.dp, RoundedCornerShape(24.dp), spotColor = BrandOrange, ambientColor = BrandYellow),
                contentAlignment = Alignment.Center
            ) {
                androidx.compose.foundation.Image(painter = painterResource(id = R.drawable.ic_vitasync_logo), contentDescription = "Logo", modifier = Modifier.fillMaxSize())
            }
            Spacer(modifier = Modifier.height(32.dp))
            Text(text = "VitaSync", style = MaterialTheme.typography.displayLarge)
            Spacer(modifier = Modifier.height(8.dp))
            Text(text = "Sync your energy, shape your life.", style = MaterialTheme.typography.bodyLarge)
        }

    }
}

@Composable
fun Dot(color: Color) { Box(modifier = Modifier.size(8.dp).clip(CircleShape).background(color)) }

@Preview(showBackground = true)
@Composable
fun SplashPreview() { VitasyncTheme { SplashScreen {} } }