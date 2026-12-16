package com.simats.vitasync

import androidx.compose.material3.OutlinedTextFieldDefaults
import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.simats.vitasync.ui.theme.*
import kotlinx.coroutines.launch

// NEW IMPORTS for your newly created folders
import com.simats.vitasync.apidata.LoginRequest
import com.simats.vitasync.service.RetrofitClient

class LoginActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            VitasyncTheme {
                Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    LoginScreen(
                        onNavigateToSignup = {
                            startActivity(Intent(this, SignupActivity::class.java))
                            @Suppress("DEPRECATION")
                            overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out)
                        },
                        onNavigateToHome = {
                            startActivity(Intent(this, HomeActivity::class.java))
                            @Suppress("DEPRECATION")
                            overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out)
                            finish()
                        }
                    )
                }
            }
        }
    }
}

@Composable
private fun LoginScreen(onNavigateToSignup: () -> Unit, onNavigateToHome: () -> Unit) {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()

    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var isLoading by remember { mutableStateOf(false) }

    val handleLogin: () -> Unit = {
        if (email.isNotEmpty() && password.isNotEmpty()) {
            isLoading = true
            coroutineScope.launch {
                try {
                    val response = RetrofitClient.api.loginUser(LoginRequest(email, password))
                    if (response.isSuccessful && response.body()?.status == "success") {
                        // Save ALL user details locally!
                        val prefs = context.getSharedPreferences("VitaSyncPrefs", android.content.Context.MODE_PRIVATE)
                        prefs.edit().apply {
                            putInt("USER_ID", response.body()?.user_id ?: -1)
                            putString("USER_NAME", response.body()?.full_name ?: "User")
                            putString("USER_EMAIL", email) // Saved email for Profile display
                        }.apply()

                        Toast.makeText(context, "Login Successful!", Toast.LENGTH_SHORT).show()
                        onNavigateToHome()
                    } else {
                        Toast.makeText(context, response.body()?.message ?: RetrofitClient.errorMessage(response, "Login Failed"), Toast.LENGTH_SHORT).show()
                    }
                } catch (e: Exception) {
                    Toast.makeText(context, RetrofitClient.NO_CONNECTION, Toast.LENGTH_LONG).show()
                    e.printStackTrace()
                } finally {
                    isLoading = false
                }
            }
        } else {
            Toast.makeText(context, "Please enter email and password", Toast.LENGTH_SHORT).show()
        }
    }

    Column(modifier = Modifier.fillMaxSize().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        Box(modifier = Modifier.size(80.dp), contentAlignment = Alignment.Center) {
            androidx.compose.foundation.Image(painter = painterResource(id = R.drawable.ic_vitasync_logo), contentDescription = null, modifier = Modifier.fillMaxSize())
        }
        Spacer(modifier = Modifier.height(24.dp))
        Text(text = "Welcome Back", fontSize = 28.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
        Spacer(modifier = Modifier.height(32.dp))

        VitaSyncTextField(value = email, onValueChange = { email = it }, label = "Email", icon = Icons.Default.Email, keyboardType = KeyboardType.Email, imeAction = ImeAction.Next)
        Spacer(modifier = Modifier.height(16.dp))
        VitaSyncTextField(value = password, onValueChange = { password = it }, label = "Password", icon = Icons.Default.Lock, isPassword = true, imeAction = ImeAction.Done, onDone = handleLogin)

        Spacer(modifier = Modifier.height(32.dp))
        Button(
            onClick = handleLogin,
            modifier = Modifier.fillMaxWidth().height(56.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent),
            contentPadding = PaddingValues(),
            shape = RoundedCornerShape(16.dp),
            enabled = !isLoading
        ) {
            Box(modifier = Modifier.fillMaxSize().background(Brush.linearGradient(listOf(BrandYellow, BrandOrange))), contentAlignment = Alignment.Center) {
                if (isLoading) {
                    CircularProgressIndicator(color = Color.White, modifier = Modifier.size(24.dp))
                } else {
                    Text(text = "Login", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
        Spacer(modifier = Modifier.height(24.dp))
        Row(
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(text = "Don't have an account? ", color = TextSecondary)
            Text(
                text = "Signup",
                color = BrandOrange,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.clickable(
                    enabled = !isLoading,
                    interactionSource = remember { androidx.compose.foundation.interaction.MutableInteractionSource() },
                    indication = null // This removes the grey background ripple!
                ) { onNavigateToSignup() }
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun VitaSyncTextField(value: String, onValueChange: (String) -> Unit, label: String, icon: androidx.compose.ui.graphics.vector.ImageVector, isPassword: Boolean = false, keyboardType: KeyboardType = KeyboardType.Text, imeAction: ImeAction = ImeAction.Next, onDone: () -> Unit = {}) {
    var passwordVisible by remember { mutableStateOf(false) }
    OutlinedTextField(
        value = value, onValueChange = onValueChange, label = { Text(label) },
        leadingIcon = { Icon(imageVector = icon, contentDescription = null, tint = TextSecondary) },
        trailingIcon = {
            if (isPassword) {
                val visibilityIcon = if (passwordVisible) Icons.Default.Visibility else Icons.Default.VisibilityOff
                IconButton(onClick = { passwordVisible = !passwordVisible }) { Icon(imageVector = visibilityIcon, contentDescription = "Toggle", tint = TextSecondary) }
            }
        },
        visualTransformation = if (isPassword && !passwordVisible) PasswordVisualTransformation() else VisualTransformation.None,
        keyboardOptions = KeyboardOptions(keyboardType = keyboardType, imeAction = imeAction), keyboardActions = KeyboardActions(onDone = { onDone() }),
        singleLine = true, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp),
        colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = BrandOrange, unfocusedBorderColor = Color.LightGray, cursorColor = BrandOrange)
    )
}

@Preview(showBackground = true)
@Composable
fun LoginPreview() { VitasyncTheme { LoginScreen({}, {}) } }