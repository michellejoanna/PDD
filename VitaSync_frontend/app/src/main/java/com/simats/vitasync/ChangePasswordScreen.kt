package com.simats.vitasync

import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.background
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import com.simats.vitasync.apidata.ChangePasswordRequest
import com.simats.vitasync.apidata.LoginRequest
import com.simats.vitasync.service.RetrofitClient
import com.simats.vitasync.ui.theme.BrandOrange
import kotlinx.coroutines.launch
import org.json.JSONObject

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChangePasswordScreen(navController: NavController) {

    val context = LocalContext.current
    val sharedPrefs = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)
    val userId = sharedPrefs.getInt("USER_ID", -1)
    val coroutineScope = rememberCoroutineScope()

    var currentPassword by remember { mutableStateOf("") }
    var newPassword by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }

    var currentPasswordVisible by remember { mutableStateOf(false) }
    var newPasswordVisible by remember { mutableStateOf(false) }

    // ADDED
    var confirmPasswordVisible by remember { mutableStateOf(false) }

    var isLoading by remember { mutableStateOf(false) }
    var isVerifying by remember { mutableStateOf(false) }
    var isVerified by remember { mutableStateOf(false) }

    // Regex Validations
    val hasMinLength = newPassword.length in 6..8
    val hasUpper = newPassword.any { it.isUpperCase() }
    val hasLower = newPassword.any { it.isLowerCase() }
    val hasNumber = newPassword.any { it.isDigit() }
    val hasSpecial = newPassword.any { "!@#\$%^&*(),.?\":{}|<>".contains(it) }

    val isNewPasswordValid =
        hasMinLength &&
                hasUpper &&
                hasLower &&
                hasNumber &&
                hasSpecial

    val doPasswordsMatch =
        newPassword.isNotEmpty() &&
                newPassword == confirmPassword

    // UPDATED
    val isFormValid =
        currentPassword.isNotEmpty() &&
                newPassword.isNotEmpty() &&
                confirmPassword.isNotEmpty() &&
                isNewPasswordValid &&
                doPasswordsMatch

    // STEP 1: Verify current password with the server
    fun verifyCurrentPassword() {

        if (currentPassword.isBlank()) return

        isVerifying = true

        coroutineScope.launch {

            try {

                // FIXED KEY: Using "USER_EMAIL" to match LoginActivity.kt
                val userEmail = sharedPrefs.getString("USER_EMAIL", "") ?: ""

                if (userEmail.isBlank()) {

                    Toast.makeText(
                        context,
                        "Session error. Please log in again.",
                        Toast.LENGTH_LONG
                    ).show()

                    isVerifying = false
                    return@launch
                }

                val request = LoginRequest(userEmail, currentPassword)
                val response = RetrofitClient.api.loginUser(request)

                if (response.isSuccessful) {

                    isVerified = true

                    Toast.makeText(
                        context,
                        "Password Verified!",
                        Toast.LENGTH_SHORT
                    ).show()

                } else {

                    Toast.makeText(
                        context,
                        "Incorrect current password.",
                        Toast.LENGTH_SHORT
                    ).show()
                }

            } catch (e: Exception) {

                Toast.makeText(
                    context,
                    "Server connection failed.",
                    Toast.LENGTH_SHORT
                ).show()

            } finally {

                isVerifying = false
            }
        }
    }

    // STEP 2: Commit change to database
    fun submitPasswordChange() {

        // ADDED
        if (newPassword != confirmPassword) {

            Toast.makeText(
                context,
                "Passwords do not match",
                Toast.LENGTH_SHORT
            ).show()

            return
        }

        isLoading = true

        coroutineScope.launch {

            try {

                val request =
                    ChangePasswordRequest(
                        userId,
                        currentPassword,
                        newPassword
                    )

                val response =
                    RetrofitClient.api.changePassword(request)

                if (response.isSuccessful) {

                    Toast.makeText(
                        context,
                        "Password updated successfully!",
                        Toast.LENGTH_LONG
                    ).show()

                    navController.popBackStack()

                } else {

                    val errorString =
                        response.errorBody()?.string() ?: ""

                    val message = try {

                        JSONObject(errorString)
                            .getString("message")

                    } catch (e: Exception) {

                        "Update Failed"
                    }

                    Toast.makeText(
                        context,
                        message,
                        Toast.LENGTH_LONG
                    ).show()
                }

            } catch (e: Exception) {

                Toast.makeText(
                    context,
                    "Network Error",
                    Toast.LENGTH_SHORT
                ).show()

            } finally {

                isLoading = false
            }
        }
    }

    Scaffold(

        topBar = {

            TopAppBar(

                title = {
                    Text(
                        "Account Security",
                        fontWeight = FontWeight.Bold
                    )
                },

                navigationIcon = {

                    IconButton(
                        onClick = {
                            navController.popBackStack()
                        }
                    ) {

                        Icon(
                            Icons.Default.ArrowBack,
                            "Back"
                        )
                    }
                },

                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = Color(0xFFFAFAFA)
                )
            )
        },

        containerColor = Color(0xFFFAFAFA)

    ) { padding ->

        Column(

            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(24.dp)

        ) {

            Text(
                "Change Password",
                fontSize = 28.sp,
                fontWeight = FontWeight.ExtraBold,
                color = Color(0xFF263238)
            )

            Spacer(modifier = Modifier.height(8.dp))

            Text(
                "Confirm your current password to set a new one.",
                color = Color.Gray,
                fontSize = 14.sp
            )

            Spacer(modifier = Modifier.height(32.dp))

            // Current Password Field (Locks after verification)
            OutlinedTextField(

                value = currentPassword,

                onValueChange = {
                    currentPassword = it
                },

                label = {
                    Text("Current Password")
                },

                modifier = Modifier.fillMaxWidth(),

                singleLine = true,

                enabled = !isVerified,

                visualTransformation =
                    if (currentPasswordVisible)
                        VisualTransformation.None
                    else
                        PasswordVisualTransformation(),

                trailingIcon = {

                    if (isVerified) {

                        Icon(
                            Icons.Default.CheckCircle,
                            "Verified",
                            tint = Color(0xFF4CAF50)
                        )

                    } else {

                        IconButton(
                            onClick = {
                                currentPasswordVisible =
                                    !currentPasswordVisible
                            }
                        ) {

                            Icon(
                                if (currentPasswordVisible)
                                    Icons.Default.Visibility
                                else
                                    Icons.Default.VisibilityOff,
                                null
                            )
                        }
                    }
                },

                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = BrandOrange,
                    disabledBorderColor = Color(0xFF4CAF50)
                )
            )

            Spacer(modifier = Modifier.height(24.dp))

            if (!isVerified) {

                // Verification Button
                Button(

                    onClick = {
                        verifyCurrentPassword()
                    },

                    enabled =
                        currentPassword.isNotEmpty() &&
                                !isVerifying,

                    modifier = Modifier
                        .fillMaxWidth()
                        .height(56.dp),

                    colors = ButtonDefaults.buttonColors(
                        containerColor = Color(0xFF263238)
                    ),

                    shape = RoundedCornerShape(16.dp)

                ) {

                    if (isVerifying)

                        CircularProgressIndicator(
                            color = Color.White,
                            modifier = Modifier.size(24.dp)
                        )

                    else

                        Text(
                            "Verify & Unlock",
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                }

            } else {

                // Revealed UI for New Password
                Surface(

                    modifier = Modifier.fillMaxWidth(),

                    shape = RoundedCornerShape(20.dp),

                    color = Color.White,

                    shadowElevation = 8.dp

                ) {

                    Column(
                        modifier = Modifier.padding(20.dp)
                    ) {

                        Text(
                            "New Password",
                            fontWeight = FontWeight.Bold,
                            color = BrandOrange
                        )

                        Spacer(modifier = Modifier.height(16.dp))

                        OutlinedTextField(

                            value = newPassword,

                            onValueChange = {
                                if (it.length <= 8)
                                    newPassword = it
                            },

                            label = {
                                Text("New Password")
                            },

                            modifier = Modifier.fillMaxWidth(),

                            singleLine = true,

                            visualTransformation =
                                if (newPasswordVisible)
                                    VisualTransformation.None
                                else
                                    PasswordVisualTransformation(),

                            trailingIcon = {

                                IconButton(
                                    onClick = {
                                        newPasswordVisible =
                                            !newPasswordVisible
                                    }
                                ) {

                                    Icon(
                                        if (newPasswordVisible)
                                            Icons.Default.Visibility
                                        else
                                            Icons.Default.VisibilityOff,
                                        null
                                    )
                                }
                            },

                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = BrandOrange
                            )
                        )

                        // Constraint Feedback
                        Column(
                            modifier = Modifier.padding(top = 8.dp)
                        ) {

                            SecurityReqRow(
                                "6-8 Characters",
                                hasMinLength
                            )

                            SecurityReqRow(
                                "Mix of Case, Number & Symbol",
                                hasUpper &&
                                        hasLower &&
                                        hasNumber &&
                                        hasSpecial
                            )
                        }

                        Spacer(modifier = Modifier.height(16.dp))

                        // UPDATED CONFIRM PASSWORD FIELD
                        OutlinedTextField(

                            value = confirmPassword,

                            onValueChange = {
                                if (it.length <= 8)
                                    confirmPassword = it
                            },

                            label = {
                                Text("Confirm New Password")
                            },

                            modifier = Modifier.fillMaxWidth(),

                            singleLine = true,

                            visualTransformation =
                                if (confirmPasswordVisible)
                                    VisualTransformation.None
                                else
                                    PasswordVisualTransformation(),

                            trailingIcon = {

                                IconButton(
                                    onClick = {
                                        confirmPasswordVisible =
                                            !confirmPasswordVisible
                                    }
                                ) {

                                    Icon(
                                        if (confirmPasswordVisible)
                                            Icons.Default.Visibility
                                        else
                                            Icons.Default.VisibilityOff,
                                        contentDescription = null
                                    )
                                }
                            },

                            isError =
                                confirmPassword.isNotEmpty() &&
                                        !doPasswordsMatch,

                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = BrandOrange,
                                errorBorderColor = Color.Red
                            )
                        )

                        // ADDED ERROR MESSAGE
                        if (
                            confirmPassword.isNotEmpty() &&
                            !doPasswordsMatch
                        ) {

                            Spacer(modifier = Modifier.height(4.dp))

                            Text(
                                text = "Passwords do not match",
                                color = Color.Red,
                                fontSize = 12.sp
                            )
                        }

                        Spacer(modifier = Modifier.height(32.dp))

                        Button(

                            onClick = {
                                submitPasswordChange()
                            },

                            enabled =
                                isFormValid &&
                                        !isLoading,

                            modifier = Modifier
                                .fillMaxWidth()
                                .height(56.dp),

                            colors = ButtonDefaults.buttonColors(
                                containerColor = BrandOrange
                            ),

                            shape = RoundedCornerShape(12.dp)

                        ) {

                            if (isLoading)

                                CircularProgressIndicator(
                                    color = Color.White,
                                    modifier = Modifier.size(24.dp)
                                )

                            else

                                Text(
                                    "Update Password",
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White
                                )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun SecurityReqRow(
    text: String,
    isValid: Boolean
) {

    Row(

        verticalAlignment = Alignment.CenterVertically,

        modifier = Modifier.padding(vertical = 2.dp)

    ) {

        Icon(

            if (isValid)
                Icons.Default.CheckCircle
            else
                Icons.Default.RadioButtonUnchecked,

            contentDescription = null,

            tint =
                if (isValid)
                    Color(0xFF4CAF50)
                else
                    Color.LightGray,

            modifier = Modifier.size(16.dp)
        )

        Spacer(modifier = Modifier.width(8.dp))

        Text(
            text,
            fontSize = 12.sp,
            color =
                if (isValid)
                    Color(0xFF4CAF50)
                else
                    Color.Gray
        )
    }
}