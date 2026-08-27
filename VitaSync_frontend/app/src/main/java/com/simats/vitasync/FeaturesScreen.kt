package com.simats.vitasync

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import com.simats.vitasync.ui.theme.BrandOrange
import com.simats.vitasync.ui.theme.BrandYellow

data class FeatureItem(val title: String, val description: String, val icon: ImageVector)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalFoundationApi::class)
@Composable
fun FeaturesScreen(navController: NavController) {
    val features = listOf(
        FeatureItem("Neural Meal Scanner", "Point your camera at any local meal. Our advanced AI instantly identifies the food, estimates portion sizes, and calculates your macros.", Icons.Default.CameraAlt),
        FeatureItem("ML Workout Tracking", "No smartwatch required. Prop up your phone and let the AI camera count your squats and push-ups with clinical precision.", Icons.Default.FitnessCenter),
        FeatureItem("Dynamic Blueprints", "Your diet and exercise plans aren't static. The AI constantly adjusts your targets based on your daily progress and feedback.", Icons.Default.AutoAwesome),
        FeatureItem("Live Pedometer", "Integrated directly with your phone's hardware sensors, VitaSync tracks your steps seamlessly in the background with zero battery drain.", Icons.Default.DirectionsWalk)
    )

    val pagerState = rememberPagerState(pageCount = { features.size })

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("App Features", fontWeight = FontWeight.Bold) },
                navigationIcon = { IconButton(onClick = { navController.popBackStack() }) { Icon(Icons.Default.ArrowBack, "Back") } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color(0xFFFAFAFA))
            )
        },
        containerColor = Color(0xFFFAFAFA)
    ) { padding ->
        Column(
            modifier = Modifier.fillMaxSize().padding(padding),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            HorizontalPager(
                state = pagerState,
                modifier = Modifier.fillMaxWidth().weight(1f)
            ) { page ->
                FeatureCard(feature = features[page])
            }

            // Dot Indicators
            Row(
                modifier = Modifier.padding(bottom = 60.dp),
                horizontalArrangement = Arrangement.Center
            ) {
                repeat(features.size) { iteration ->
                    val color = if (pagerState.currentPage == iteration) BrandOrange else Color.LightGray
                    val size = if (pagerState.currentPage == iteration) 12.dp else 8.dp
                    Box(
                        modifier = Modifier
                            .padding(4.dp)
                            .clip(CircleShape)
                            .background(color)
                            .size(size)
                    )
                }
            }
        }
    }
}

@Composable
fun FeatureCard(feature: FeatureItem) {
    Column(
        modifier = Modifier.fillMaxSize().padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Surface(
            modifier = Modifier.fillMaxWidth().shadow(20.dp, RoundedCornerShape(32.dp), spotColor = BrandOrange),
            shape = RoundedCornerShape(32.dp),
            color = Color.White
        ) {
            Column(
                modifier = Modifier.padding(32.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Box(
                    modifier = Modifier
                        .size(100.dp)
                        .background(Brush.linearGradient(listOf(BrandYellow, BrandOrange)), CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(feature.icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(50.dp))
                }
                Spacer(modifier = Modifier.height(32.dp))
                Text(feature.title, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = Color(0xFF263238), textAlign = TextAlign.Center)
                Spacer(modifier = Modifier.height(16.dp))
                Text(feature.description, fontSize = 16.sp, color = Color.Gray, textAlign = TextAlign.Center, lineHeight = 24.sp)
            }
        }
    }
}