package com.simats.vitasync

import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import com.simats.vitasync.service.RetrofitClient
import com.simats.vitasync.ui.theme.BrandOrange
import com.simats.vitasync.ui.theme.TextPrimary
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(navController: NavController) {
    val context = LocalContext.current
    val sharedPrefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)
    val coroutineScope = rememberCoroutineScope()

    // Dialog States
    var showLogoutDialog by remember { mutableStateOf(false) }
    var showDeleteDialog by remember { mutableStateOf(false) }
    var deleteConfirmationText by remember { mutableStateOf("") }
    var isDeleting by remember { mutableStateOf(false) }

    fun performLogout() {
        // Wipe all local storage
        sharedPrefs.edit().clear().apply()
        // Kick back to login
        navController.navigate("login") {
            popUpTo(0) { inclusive = true }
        }
    }

    fun performDeleteAccount() {
        isDeleting = true
        val userId = sharedPrefs.getInt("USER_ID", -1)

        coroutineScope.launch {
            try {
                val requestMap = java.util.HashMap<String, Int>()
                requestMap["user_id"] = userId
                val response = RetrofitClient.api.deleteAccount(requestMap)

                if (response.isSuccessful) {
                    Toast.makeText(context, "Account permanently deleted.", Toast.LENGTH_LONG).show()
                    performLogout() // Same wipe process as logout
                } else {
                    Toast.makeText(context, "Failed to delete account.", Toast.LENGTH_SHORT).show()
                    isDeleting = false
                    showDeleteDialog = false
                }
            } catch (_: Exception) {
                Toast.makeText(context, "Network Error", Toast.LENGTH_SHORT).show()
                isDeleting = false
                showDeleteDialog = false
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Settings", fontWeight = FontWeight.Bold, fontSize = 24.sp, color = Color(0xFF1C2434)) },
                navigationIcon = {
                    IconButton(onClick = { navController.popBackStack() }) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back", tint = Color(0xFF1C2434))
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.White)
            )
        },
        containerColor = Color.White
    ) { innerPadding ->
        Column(
            modifier = Modifier.fillMaxSize().padding(innerPadding).padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Options List
            SettingsCard(icon = Icons.Default.StarBorder, title = "App Features") { navController.navigate("features") }
            Spacer(modifier = Modifier.height(16.dp))

            // PHASE 29: Notifications Link
            SettingsCard(icon = Icons.Default.NotificationsActive, title = "Notifications") { navController.navigate("notifications") }
            Spacer(modifier = Modifier.height(16.dp))

            // FIXED: Using built-in Info icon
            SettingsCard(icon = Icons.Default.Info, title = "About My Application") { navController.navigate("about") }
            Spacer(modifier = Modifier.height(16.dp))

            // FIXED: Using built-in Lock icon
            SettingsCard(icon = Icons.Default.Lock, title = "Change Password") { navController.navigate("change_password") }
            Spacer(modifier = Modifier.height(48.dp))

            // Logout Button (Matches Mockup)
            OutlinedButton(
                onClick = { showLogoutDialog = true },
                modifier = Modifier.fillMaxWidth().height(56.dp),
                shape = RoundedCornerShape(28.dp),
                border = androidx.compose.foundation.BorderStroke(1.5.dp, BrandOrange),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = BrandOrange)
            ) {
                Text("Logout", fontSize = 16.sp, fontWeight = FontWeight.Bold)
            }

            Spacer(modifier = Modifier.height(24.dp))

            // Delete Account Text
            Text(
                text = "Delete Account",
                color = Color(0xFFD32F2F),
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.clickable { showDeleteDialog = true }.padding(8.dp)
            )
        }
    }

    // LOGOUT DIALOG
    if (showLogoutDialog) {
        AlertDialog(
            onDismissRequest = { showLogoutDialog = false },
            title = { Text("Logout", fontWeight = FontWeight.Bold) },
            text = { Text("Are you sure you want to log out of your account?") },
            confirmButton = {
                TextButton(onClick = { performLogout() }) { Text("Yes", color = BrandOrange, fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = { showLogoutDialog = false }) { Text("No", color = Color.Gray) }
            },
            containerColor = Color.White,
            shape = RoundedCornerShape(16.dp)
        )
    }

    // DELETE ACCOUNT DIALOG (High Security)
    if (showDeleteDialog) {
        AlertDialog(
            onDismissRequest = { if (!isDeleting) showDeleteDialog = false },
            title = { Text("Delete Account", fontWeight = FontWeight.Bold, color = Color(0xFFD32F2F)) },
            text = {
                Column {
                    Text("This action is permanent and cannot be undone. All your health data, blueprints, and history will be wiped instantly.", color = Color.DarkGray, fontSize = 14.sp)
                    Spacer(modifier = Modifier.height(16.dp))
                    Text("Type 'delete' to confirm:", fontSize = 14.sp, fontWeight = FontWeight.Bold)
                    Spacer(modifier = Modifier.height(8.dp))
                    OutlinedTextField(
                        value = deleteConfirmationText,
                        onValueChange = { deleteConfirmationText = it },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Color(0xFFD32F2F))
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = { performDeleteAccount() },
                    enabled = deleteConfirmationText.equals("delete", ignoreCase = true) && !isDeleting,
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFD32F2F), disabledContainerColor = Color.LightGray)
                ) {
                    if (isDeleting) {
                        CircularProgressIndicator(modifier = Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
                    } else {
                        Text("Delete Everything", color = Color.White, fontWeight = FontWeight.Bold)
                    }
                }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteDialog = false }, enabled = !isDeleting) { Text("Cancel", color = Color.Gray) }
            },
            containerColor = Color.White,
            shape = RoundedCornerShape(16.dp)
        )
    }
}

@Composable
fun SettingsCard(icon: ImageVector, title: String, onClick: () -> Unit) {
    Surface(
        modifier = Modifier.fillMaxWidth().shadow(6.dp, RoundedCornerShape(16.dp), spotColor = Color(0x1A000000)).clickable { onClick() },
        shape = RoundedCornerShape(16.dp),
        color = Color(0xFFFCFCFC) // Slightly off-white to match mockup
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 20.dp, vertical = 18.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier.size(40.dp).background(Color(0xFFFFF3E0), RoundedCornerShape(8.dp)),
                contentAlignment = Alignment.Center
            ) {
                Icon(icon, contentDescription = null, tint = BrandOrange, modifier = Modifier.size(24.dp))
            }
            Spacer(modifier = Modifier.width(16.dp))
            Text(title, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = TextPrimary, modifier = Modifier.weight(1f))
            Icon(Icons.Default.ChevronRight, contentDescription = null, tint = Color.LightGray)
        }
    }
}