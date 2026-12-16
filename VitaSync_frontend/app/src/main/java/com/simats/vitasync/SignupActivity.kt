package com.simats.vitasync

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
import androidx.compose.material.icons.filled.*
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
import com.simats.vitasync.apidata.SignupRequest
import com.simats.vitasync.service.RetrofitClient

class SignupActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            VitasyncTheme {
                Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    SignupScreen(
                        onNavigateToLogin = {
                            startActivity(android.content.Intent(this@SignupActivity, LoginActivity::class.java))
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
private fun SignupScreen(onNavigateToLogin: () -> Unit) {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()

    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }
    var isLoading by remember { mutableStateOf(false) }

    // Strict Validations
    val isNameValid = name.matches(Regex("^[a-zA-Z]+$"))
    val isEmailValid = email.matches(Regex("^[A-Za-z0-9._%+-]+@(gmail\\.com|saveetha\\.com|mail\\.com)$", RegexOption.IGNORE_CASE))

    // Dynamic Password Logic
    val hasUpper = password.any { it.isUpperCase() }
    val hasLower = password.any { it.isLowerCase() }
    val hasNumber = password.any { it.isDigit() }
    val hasSpecial = password.any { !it.isLetterOrDigit() && !it.isWhitespace() }
    val hasNoSpace = !password.contains(" ")
    val isRightLength = password.length in 6..8
    val isPasswordValid = hasUpper && hasLower && hasNumber && hasSpecial && hasNoSpace && isRightLength

    val isConfirmValid = password == confirmPassword && confirmPassword.isNotEmpty()

    val handleSignup: () -> Unit = {
        if (isNameValid && isEmailValid && isPasswordValid && isConfirmValid) {
            isLoading = true
            coroutineScope.launch {
                try {
                    val response = RetrofitClient.api.signupUser(SignupRequest(name, email, password))
                    if (response.isSuccessful && response.body()?.status == "success") {
                        Toast.makeText(context, "Registered successfully! Please login.", Toast.LENGTH_LONG).show()
                        onNavigateToLogin()
                    } else {
                        Toast.makeText(context, response.body()?.message ?: RetrofitClient.errorMessage(response, "Registration Failed"), Toast.LENGTH_SHORT).show()
                    }
                } catch (e: Exception) {
                    Toast.makeText(context, RetrofitClient.NO_CONNECTION, Toast.LENGTH_LONG).show()
                    e.printStackTrace()
                } finally {
                    isLoading = false
                }
            }
        } else {
            Toast.makeText(context, "Please fix the errors before submitting", Toast.LENGTH_SHORT).show()
        }
    }

    Column(modifier = Modifier.fillMaxSize().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        Box(modifier = Modifier.size(60.dp), contentAlignment = Alignment.Center) {
            androidx.compose.foundation.Image(painter = painterResource(id = R.drawable.ic_vitasync_logo), contentDescription = null, modifier = Modifier.fillMaxSize())
        }
        Spacer(modifier = Modifier.height(16.dp))
        Text(text = "Create Account", fontSize = 28.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
        Spacer(modifier = Modifier.height(32.dp))

        VitaSyncTextField(value = name, onValueChange = { name = it }, label = "Full Name (No spaces)", icon = Icons.Default.Person, imeAction = ImeAction.Next, isError = name.isNotEmpty() && !isNameValid, errorMessage = "Only letters, no spaces allowed.", isValidated = isNameValid)
        Spacer(modifier = Modifier.height(16.dp))
        VitaSyncTextField(value = email, onValueChange = { email = it }, label = "Email", icon = Icons.Default.Email, keyboardType = KeyboardType.Email, imeAction = ImeAction.Next, isError = email.isNotEmpty() && !isEmailValid, errorMessage = "Must be @gmail.com, @saveetha.com, or @mail.com", isValidated = isEmailValid)
        Spacer(modifier = Modifier.height(16.dp))

        // Password Field
        VitaSyncTextField(value = password, onValueChange = { password = it }, label = "Password", icon = Icons.Default.Lock, isPassword = true, imeAction = ImeAction.Next, isError = password.isNotEmpty() && !isPasswordValid, errorMessage = "", isValidated = isPasswordValid)

        // Dynamic Checklist
        if (password.isNotEmpty() && !isPasswordValid) {
            Column(modifier = Modifier.fillMaxWidth().padding(start = 8.dp, top = 4.dp)) {
                PasswordChecklistItem("6-8 Characters", isRightLength)
                PasswordChecklistItem("1 Uppercase & 1 Lowercase", hasUpper && hasLower)
                PasswordChecklistItem("1 Number & 1 Special Char", hasNumber && hasSpecial)
                PasswordChecklistItem("No Spaces", hasNoSpace)
            }
        }

        Spacer(modifier = Modifier.height(16.dp))
        VitaSyncTextField(value = confirmPassword, onValueChange = { confirmPassword = it }, label = "Confirm Password", icon = Icons.Default.Lock, isPassword = true, imeAction = ImeAction.Done, isError = confirmPassword.isNotEmpty() && !isConfirmValid, errorMessage = "Passwords do not match.", isValidated = isConfirmValid, onDone = handleSignup)

        Spacer(modifier = Modifier.height(32.dp))
        Button(
            onClick = handleSignup,
            modifier = Modifier.fillMaxWidth().height(56.dp), colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent), contentPadding = PaddingValues(), shape = RoundedCornerShape(16.dp),
            enabled = !isLoading
        ) {
            Box(modifier = Modifier.fillMaxSize().background(Brush.linearGradient(listOf(BrandYellow, BrandOrange))), contentAlignment = Alignment.Center) {
                if (isLoading) {
                    CircularProgressIndicator(color = Color.White, modifier = Modifier.size(24.dp))
                } else {
                    Text(text = "Sign up", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
        Spacer(modifier = Modifier.height(24.dp))
        Row(
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(text = "Already have an account? ", color = TextSecondary)
            Text(
                text = "Login",
                color = BrandOrange,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.clickable(
                    enabled = !isLoading,
                    interactionSource = remember { androidx.compose.foundation.interaction.MutableInteractionSource() },
                    indication = null // This removes the grey background ripple!
                ) { onNavigateToLogin() }
            )
        }
    }
}

@Composable
fun PasswordChecklistItem(text: String, isValid: Boolean) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(imageVector = if (isValid) Icons.Default.CheckCircle else Icons.Default.Cancel, contentDescription = null, tint = if (isValid) Color(0xFF4CAF50) else Color.Red, modifier = Modifier.size(12.dp))
        Spacer(modifier = Modifier.width(4.dp))
        Text(text = text, fontSize = 10.sp, color = if (isValid) Color(0xFF4CAF50) else Color.Red)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun VitaSyncTextField(value: String, onValueChange: (String) -> Unit, label: String, icon: androidx.compose.ui.graphics.vector.ImageVector, isPassword: Boolean = false, keyboardType: KeyboardType = KeyboardType.Text, imeAction: ImeAction = ImeAction.Next, onDone: () -> Unit = {}, isError: Boolean = false, errorMessage: String = "", isValidated: Boolean = false) {
    var passwordVisible by remember { mutableStateOf(false) }
    Column {
        OutlinedTextField(
            value = value, onValueChange = onValueChange, label = { Text(label) },
            leadingIcon = { Icon(imageVector = icon, contentDescription = null, tint = TextSecondary) },
            trailingIcon = {
                if (isPassword) {
                    val visibilityIcon = if (passwordVisible) Icons.Default.Visibility else Icons.Default.VisibilityOff
                    IconButton(onClick = { passwordVisible = !passwordVisible }) { Icon(imageVector = visibilityIcon, contentDescription = "Toggle", tint = TextSecondary) }
                } else if (isValidated && value.isNotEmpty()) {
                    Icon(imageVector = Icons.Default.CheckCircle, contentDescription = "Valid", tint = Color(0xFF4CAF50))
                }
            },
            visualTransformation = if (isPassword && !passwordVisible) PasswordVisualTransformation() else VisualTransformation.None,
            keyboardOptions = KeyboardOptions(keyboardType = keyboardType, imeAction = imeAction), keyboardActions = KeyboardActions(onDone = { onDone() }),
            singleLine = true, isError = isError, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp),
            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = BrandOrange, unfocusedBorderColor = Color.LightGray, cursorColor = BrandOrange, errorBorderColor = Color.Red)
        )
        if (isError && errorMessage.isNotEmpty()) {
            Text(text = errorMessage, color = Color.Red, fontSize = 12.sp, modifier = Modifier.padding(start = 8.dp, top = 4.dp))
        }
    }
}

@Preview(showBackground = true)
@Composable
fun SignupPreview() { VitasyncTheme { SignupScreen {} } }