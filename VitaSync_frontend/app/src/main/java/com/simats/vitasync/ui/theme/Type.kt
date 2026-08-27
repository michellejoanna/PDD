package com.simats.vitasync.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

val Typography = Typography(
    // Used for the main "VitaSync" Title
    displayLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.ExtraBold,
        fontSize = 48.sp,
        color = TextPrimary,
        letterSpacing = (-1).sp
    ),
    // Used for "Sync your energy, shape your life."
    bodyLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 18.sp,
        color = TextSecondary,
        letterSpacing = 0.5.sp
    ),
    // Used for "INITIALIZING VITALITY"
    labelSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 12.sp,
        color = TextTertiary,
        letterSpacing = 2.sp // Widely spaced out
    )
)