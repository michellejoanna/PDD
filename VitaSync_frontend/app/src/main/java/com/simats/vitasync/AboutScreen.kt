package com.simats.vitasync

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import com.simats.vitasync.ui.theme.BrandOrange
import com.simats.vitasync.ui.theme.BrandYellow

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AboutScreen(navController: NavController) {
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("About VitaSync", fontWeight = FontWeight.Bold) },
                navigationIcon = { IconButton(onClick = { navController.popBackStack() }) { Icon(Icons.Default.ArrowBack, "Back") } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color(0xFFFAFAFA))
            )
        },
        containerColor = Color(0xFFFAFAFA)
    ) { padding ->
        Column(
            modifier = Modifier.fillMaxSize().padding(padding).padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Spacer(modifier = Modifier.height(20.dp))

            // App Logo/Icon Representation
            Box(
                modifier = Modifier
                    .size(120.dp)
                    .shadow(15.dp, CircleShape, spotColor = BrandOrange)
                    .background(Brush.linearGradient(listOf(BrandYellow, BrandOrange)), CircleShape),
                contentAlignment = Alignment.Center
            ) {
                Icon(Icons.Default.Favorite, contentDescription = "VitaSync", tint = Color.White, modifier = Modifier.size(60.dp))
            }

            Spacer(modifier = Modifier.height(24.dp))
            Text("VitaSync", fontSize = 32.sp, fontWeight = FontWeight.ExtraBold, color = Color(0xFF263238))
            Text("Version 1.0.0", fontSize = 14.sp, color = Color.Gray, fontWeight = FontWeight.Bold)

            Spacer(modifier = Modifier.height(40.dp))

            Surface(
                modifier = Modifier.fillMaxWidth().shadow(10.dp, RoundedCornerShape(20.dp), spotColor = Color(0x1A000000)),
                shape = RoundedCornerShape(20.dp),
                color = Color.White
            ) {
                Column(modifier = Modifier.padding(24.dp)) {
                    Text("Our Mission", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Color(0xFF263238))
                    Spacer(modifier = Modifier.height(12.dp))
                    Text(
                        "VitaSync is a next-generation clinical fitness and nutrition ecosystem. By combining localized AI dietary coaching with real-time neural camera tracking, we aim to make professional health guidance accessible, highly accurate, and deeply personalized to your regional lifestyle.",
                        fontSize = 15.sp,
                        color = Color.DarkGray,
                        lineHeight = 24.sp,
                        textAlign = TextAlign.Justify
                    )
                }
            }

            Spacer(modifier = Modifier.weight(1f))

            // Developer Credit
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Crafted with passion by", fontSize = 14.sp, color = Color.Gray)
                Spacer(modifier = Modifier.height(4.dp))
                Text("Michelle joanna G", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = BrandOrange)
                Spacer(modifier = Modifier.height(16.dp))
            }
        }
    }
}