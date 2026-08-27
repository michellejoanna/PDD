package com.simats.vitasync

import android.Manifest
import android.app.DatePickerDialog
import android.content.Context
import android.location.Geocoder
import android.net.Uri
import android.preference.PreferenceManager
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import coil.compose.AsyncImage
import coil.request.ImageRequest
import com.google.android.gms.location.LocationServices
import com.simats.vitasync.ui.theme.*
import kotlinx.coroutines.launch
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.osmdroid.config.Configuration
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import java.io.File
import java.io.FileOutputStream
import java.util.Calendar
import java.util.Locale
import com.simats.vitasync.service.RetrofitClient

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileScreen() {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()

    val sharedPreferences = context.getSharedPreferences("VitaSyncPrefs", Context.MODE_PRIVATE)
    val currentUserId = sharedPreferences.getInt("USER_ID", -1)
    val savedEmail = sharedPreferences.getString("USER_EMAIL", "Not Set") ?: "Not Set"

    var showDialog by remember { mutableStateOf(false) }
    var currentEditLabel by remember { mutableStateOf("") }
    var currentEditValue by remember { mutableStateOf("") }
    var dialogError by remember { mutableStateOf("") }
    var isLoading by remember { mutableStateOf(false) }
    var isFetchingData by remember { mutableStateOf(true) }

    // User Data States
    var userName by remember { mutableStateOf("Loading...") }
    var userHandle by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var height by remember { mutableStateOf("") }
    var weight by remember { mutableStateOf("") }
    var dob by remember { mutableStateOf("") }
    var age by remember { mutableStateOf("0") }
    var gender by remember { mutableStateOf("") } // NEW
    var genderDropdownExpanded by remember { mutableStateOf(false) } // NEW
    var nationality by remember { mutableStateOf("") }
    var region by remember { mutableStateOf("") }

    // NEW: Server Image URL State
    var serverImageUri by remember { mutableStateOf<String?>(null) }

    // Fetch Saved Profile Data on Load!
    LaunchedEffect(Unit) {
        if (currentUserId != -1) {
            try {
                val response = RetrofitClient.api.getProfile(currentUserId)
                if (response.isSuccessful && response.body() != null) {
                    val data = response.body()!!
                    userName = data.full_name ?: ""
                    userHandle = data.username ?: ""
                    phone = data.phone ?: ""
                    height = data.height ?: ""
                    weight = data.weight ?: ""
                    dob = data.dob ?: ""
                    gender = data.gender ?: "" // FIXED: Just assign the value, no 'remember' allowed in try/catch!
                    nationality = data.nationality ?: ""
                    region = data.region ?: ""

                    // Construct full image URL if it exists
                    if (!data.profile_image.isNullOrEmpty()) {
                        val cleanPath = data.profile_image.replace("\\", "/")
                        // Dynamically grabs IP from RetrofitClient + Cache-Buster
                        serverImageUri = "${RetrofitClient.BASE_URL}$cleanPath?t=${System.currentTimeMillis()}"
                    }

                    // Calculate Age from DB value
                    if (dob.isNotEmpty() && dob.contains("/")) {
                        val parts = dob.split("/")
                        if (parts.size == 3) {
                            val year = parts[2].toInt()
                            val month = parts[1].toInt() - 1
                            val day = parts[0].toInt()
                            var calcAge = Calendar.getInstance().get(Calendar.YEAR) - year
                            if (Calendar.getInstance().get(Calendar.DAY_OF_YEAR) < Calendar.getInstance().apply { set(year, month, day) }.get(Calendar.DAY_OF_YEAR)) {
                                calcAge--
                            }
                            age = calcAge.toString()
                        }
                    }
                }
            } catch (e: Exception) {
                userName = "Error Loading"
            } finally {
                isFetchingData = false
            }
        } else {
            isFetchingData = false
            userName = "Please Login Again"
        }
    }

    // Location Data & Map States
    var locationDialogVisible by remember { mutableStateOf(false) }
    var mapDialogVisible by remember { mutableStateOf(false) }
    var locationLoading by remember { mutableStateOf(false) }
    val fusedLocationClient = remember { LocationServices.getFusedLocationProviderClient(context) }

    val locationPermissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { permissions ->
        if (permissions[Manifest.permission.ACCESS_FINE_LOCATION] == true || permissions[Manifest.permission.ACCESS_COARSE_LOCATION] == true) {
            try {
                fusedLocationClient.lastLocation.addOnSuccessListener { location ->
                    if (location != null) {
                        val geocoder = Geocoder(context, Locale.getDefault())
                        val addresses = geocoder.getFromLocation(location.latitude, location.longitude, 1)
                        if (!addresses.isNullOrEmpty()) {
                            region = addresses[0].locality ?: addresses[0].adminArea ?: "Unknown Region"
                            nationality = addresses[0].countryName ?: "Unknown Country"
                            Toast.makeText(context, "Location Found: $region, $nationality", Toast.LENGTH_SHORT).show()
                            locationDialogVisible = false
                        }
                    } else {
                        Toast.makeText(context, "Ensure GPS is ON and try again", Toast.LENGTH_LONG).show()
                    }
                    locationLoading = false
                }
            } catch (e: SecurityException) { locationLoading = false }
        } else {
            Toast.makeText(context, "Location permission denied", Toast.LENGTH_SHORT).show()
            locationLoading = false
        }
    }

    var imageUri by remember { mutableStateOf<Uri?>(null) }
    val galleryLauncher = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? -> imageUri = uri }

    val openDialog = { label: String, value: String ->
        currentEditLabel = label
        currentEditValue = value.replace(Regex("[^0-9a-zA-Z. @+]"), "")
        dialogError = ""
        showDialog = true
    }

    val calendar = Calendar.getInstance()
    val datePickerDialog = DatePickerDialog(
        context,
        { _, year, month, dayOfMonth ->
            dob = "$dayOfMonth/${month + 1}/$year"
            var calcAge = Calendar.getInstance().get(Calendar.YEAR) - year
            if (Calendar.getInstance().get(Calendar.DAY_OF_YEAR) < Calendar.getInstance().apply { set(year, month, dayOfMonth) }.get(Calendar.DAY_OF_YEAR)) calcAge--
            age = calcAge.toString()
        },
        calendar.get(Calendar.YEAR), calendar.get(Calendar.MONTH), calendar.get(Calendar.DAY_OF_MONTH)
    )

    val validateAndSave = { newValue: String ->
        var isValid = true
        dialogError = ""

        when (currentEditLabel) {
            "USERNAME" -> {
                if (newValue.contains(" ")) { dialogError = "Username cannot contain spaces."; isValid = false }
                else userHandle = newValue
            }
            "FULL NAME" -> {
                if (!newValue.matches(Regex("^[a-zA-Z ]+$"))) { dialogError = "Letters only."; isValid = false }
                else userName = newValue
            }
            "PHONE" -> {
                val cleanPhone = newValue.replace(Regex("[^0-9]"), "")
                if (cleanPhone.length != 10) { dialogError = "Must be exactly 10 digits."; isValid = false }
                else phone = cleanPhone
            }
            "HEIGHT" -> {
                val h = newValue.toIntOrNull() ?: 0
                if (h !in 50..300) { dialogError = "Enter valid height (50-300)."; isValid = false }
                else height = newValue
            }
            "WEIGHT" -> {
                val w = newValue.toIntOrNull() ?: 0
                if (w !in 20..500) { dialogError = "Enter valid weight (20-500)."; isValid = false }
                else weight = newValue
            }
        }
        if (isValid) showDialog = false
    }

    val uploadProfileToCloud: () -> Unit = {
        if (currentUserId == -1) {
            Toast.makeText(context, "User ID not found. Please log out and log back in.", Toast.LENGTH_LONG).show()
        } else {
            isLoading = true
            coroutineScope.launch {
                try {
                    val userIdReq = currentUserId.toString().toRequestBody("text/plain".toMediaTypeOrNull())
                    val userNameReq = userHandle.toRequestBody("text/plain".toMediaTypeOrNull())
                    val fullNameReq = userName.toRequestBody("text/plain".toMediaTypeOrNull())
                    val heightReq = height.toRequestBody("text/plain".toMediaTypeOrNull())
                    val weightReq = weight.toRequestBody("text/plain".toMediaTypeOrNull())
                    val phoneReq = phone.toRequestBody("text/plain".toMediaTypeOrNull())
                    val dobReq = dob.toRequestBody("text/plain".toMediaTypeOrNull())
                    val genderReq = gender.toRequestBody("text/plain".toMediaTypeOrNull()) // NEW
                    val natReq = nationality.toRequestBody("text/plain".toMediaTypeOrNull())
                    val regReq = region.toRequestBody("text/plain".toMediaTypeOrNull())

                    var imagePart: MultipartBody.Part? = null
                    imageUri?.let { uri ->
                        val inputStream = context.contentResolver.openInputStream(uri)
                        val file = File(context.cacheDir, "profile_upload.jpg")
                        val outputStream = FileOutputStream(file)
                        inputStream?.copyTo(outputStream)
                        inputStream?.close()
                        outputStream.close()
                        val requestFile = file.asRequestBody("image/*".toMediaTypeOrNull())
                        imagePart = MultipartBody.Part.createFormData("profile_image", file.name, requestFile)
                    }

                    val response = RetrofitClient.api.updateProfile(userIdReq, userNameReq, fullNameReq, heightReq, weightReq, phoneReq, dobReq, genderReq, natReq, regReq, imagePart) // Added genderReq

                    if (response.isSuccessful && response.body()?.status == "success") {
                        Toast.makeText(context, "Profile Saved Successfully!", Toast.LENGTH_SHORT).show()
                        sharedPreferences.edit()
                            .putString("USER_NAME", userName)
                            .putString("HEIGHT", height)
                            .putString("WEIGHT", weight)
                            .putString("REGION", region)
                            .putString("DOB", dob)
                            .putString("GENDER", gender) // NEW: Saved to unlock the screens!
                            .apply()

                        // Clear local picker state and immediately bust the cache to update the UI

                        // Clear local picker state and immediately bust the cache to update the UI
                        imageUri = null
                        serverImageUri = serverImageUri?.substringBefore("?") + "?t=${System.currentTimeMillis()}"
                    } else {
                        Toast.makeText(context, response.body()?.message ?: "Update Failed", Toast.LENGTH_SHORT).show()
                    }
                } catch (e: Exception) {
                    Toast.makeText(context, "Network Error", Toast.LENGTH_SHORT).show()
                } finally {
                    isLoading = false
                }
            }
        }
    }

    Box(modifier = Modifier.fillMaxSize().background(Color(0xFFFAFAFA))) {
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(horizontal = 24.dp),
            contentPadding = PaddingValues(top = 48.dp, bottom = 120.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            item { Text("My Profile", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary) }
            item { Spacer(modifier = Modifier.height(32.dp)) }

            if (isFetchingData) {
                item { CircularProgressIndicator(color = BrandOrange, modifier = Modifier.padding(top = 50.dp)) }
            } else {
                // NEW: Pass BOTH uris to the Avatar
                item { ProfileAvatar(imageUri, serverImageUri, { galleryLauncher.launch("image/*") }) }

                item { Spacer(modifier = Modifier.height(16.dp)) }
                item { Text(userName, fontSize = 26.sp, fontWeight = FontWeight.Bold, color = TextPrimary) }
                item { Text(if (userHandle.isNotEmpty()) "@$userHandle" else "@username", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = BrandOrange) }
                item { Spacer(modifier = Modifier.height(4.dp)) }
                item { Text(if (age == "0") "Age not set" else "$age Years Old", fontSize = 12.sp, color = Color.Gray) }
                item { Spacer(modifier = Modifier.height(32.dp)) }

                item { Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Start) { Text("ACCOUNT", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color(0xFF90A4AE), letterSpacing = 1.sp) } }
                item { Spacer(modifier = Modifier.height(16.dp)) }
                item { ProfileDetailItem(Icons.Default.Email, "EMAIL", savedEmail, showEdit = false) {} }
                item { Spacer(modifier = Modifier.height(12.dp)) }
                item { ProfileDetailItem(Icons.Default.AlternateEmail, "USERNAME", userHandle.ifEmpty { "Not Set" }) { openDialog("USERNAME", userHandle) } }

                item { Spacer(modifier = Modifier.height(24.dp)) }
                item { Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Start) { Text("PERSONAL DETAILS", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color(0xFF90A4AE), letterSpacing = 1.sp) } }
                item { Spacer(modifier = Modifier.height(16.dp)) }
                item { ProfileDetailItem(Icons.Default.PersonOutline, "FULL NAME", userName) { openDialog("FULL NAME", userName) } }
                item { Spacer(modifier = Modifier.height(12.dp)) }
                item { ProfileDetailItem(Icons.Default.Cake, "DATE OF BIRTH", dob.ifEmpty { "Not Set" }) { datePickerDialog.show() } }
                item { Spacer(modifier = Modifier.height(12.dp)) }

                // NEW: Gender Dropdown Item
                item {
                    Box {
                        ProfileDetailItem(Icons.Default.Wc, "GENDER", gender.ifEmpty { "Not Set" }) { genderDropdownExpanded = true }
                        DropdownMenu(expanded = genderDropdownExpanded, onDismissRequest = { genderDropdownExpanded = false }) {
                            DropdownMenuItem(text = { Text("Male") }, onClick = { gender = "Male"; genderDropdownExpanded = false })
                            DropdownMenuItem(text = { Text("Female") }, onClick = { gender = "Female"; genderDropdownExpanded = false })
                            DropdownMenuItem(text = { Text("Other") }, onClick = { gender = "Other"; genderDropdownExpanded = false })
                        }
                    }
                }
                item { Spacer(modifier = Modifier.height(12.dp)) }

                item { ProfileDetailItem(Icons.Default.Public, "LOCATION", if(nationality.isNotEmpty()) "$region, $nationality" else "Not Set") { locationDialogVisible = true } }
                item { Spacer(modifier = Modifier.height(12.dp)) }
                item { ProfileDetailItem(Icons.Default.Straighten, "HEIGHT", if(height.isEmpty()) "Not Set" else "$height cm") { openDialog("HEIGHT", height) } }
                item { Spacer(modifier = Modifier.height(12.dp)) }
                item { ProfileDetailItem(Icons.Default.MonitorWeight, "WEIGHT", if(weight.isEmpty()) "Not Set" else "$weight kg") { openDialog("WEIGHT", weight) } }
                item { Spacer(modifier = Modifier.height(12.dp)) }
                item { ProfileDetailItem(Icons.Default.Phone, "PHONE", phone.ifEmpty { "Not Set" }) { openDialog("PHONE", phone) } }

                item { Spacer(modifier = Modifier.height(40.dp)) }

                item {
                    Button(
                        onClick = uploadProfileToCloud,
                        modifier = Modifier.fillMaxWidth().height(56.dp).shadow(8.dp, RoundedCornerShape(16.dp), spotColor = BrandOrange),
                        colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent), contentPadding = PaddingValues(), enabled = !isLoading
                    ) {
                        Box(modifier = Modifier.fillMaxSize().background(Brush.linearGradient(listOf(BrandYellow, BrandOrange))), contentAlignment = Alignment.Center) {
                            if (isLoading) CircularProgressIndicator(color = Color.White, modifier = Modifier.size(24.dp))
                            else Text("Save Profile", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        if (showDialog) {
            EditProfileDialog(currentEditLabel, currentEditValue, dialogError, { showDialog = false }, validateAndSave)
        }

        if (locationDialogVisible) {
            Dialog(onDismissRequest = { locationDialogVisible = false }) {
                Surface(shape = RoundedCornerShape(24.dp), color = Color.White, modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                    Column(modifier = Modifier.padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("Set Location", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                        Spacer(modifier = Modifier.height(24.dp))

                        Button(
                            onClick = {
                                locationLoading = true
                                locationPermissionLauncher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
                            },
                            modifier = Modifier.fillMaxWidth().height(48.dp), colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFE3F2FD)), shape = RoundedCornerShape(12.dp)
                        ) {
                            if (locationLoading) {
                                CircularProgressIndicator(color = Color(0xFF1E88E5), modifier = Modifier.size(24.dp))
                            } else {
                                Icon(Icons.Default.MyLocation, contentDescription = null, tint = Color(0xFF1E88E5), modifier = Modifier.size(20.dp))
                                Spacer(modifier = Modifier.width(8.dp))
                                Text("Fetch Current Location", color = Color(0xFF1E88E5), fontWeight = FontWeight.Bold)
                            }
                        }

                        Spacer(modifier = Modifier.height(16.dp))
                        OutlinedButton(
                            onClick = {
                                locationDialogVisible = false
                                mapDialogVisible = true
                            },
                            modifier = Modifier.fillMaxWidth().height(48.dp), shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(Icons.Default.Map, contentDescription = null, tint = BrandOrange, modifier = Modifier.size(20.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Pick from Map", color = BrandOrange, fontWeight = FontWeight.Bold)
                        }

                        Spacer(modifier = Modifier.height(32.dp))
                        TextButton(onClick = { locationDialogVisible = false }) {
                            Text("Cancel", color = Color.Gray, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        if (mapDialogVisible) {
            var mapViewRef by remember { mutableStateOf<MapView?>(null) }
            Dialog(onDismissRequest = { mapDialogVisible = false }) {
                Surface(shape = RoundedCornerShape(24.dp), color = Color.White, modifier = Modifier.fillMaxWidth().height(500.dp).padding(8.dp)) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        AndroidView(
                            factory = { ctx ->
                                Configuration.getInstance().load(ctx, PreferenceManager.getDefaultSharedPreferences(ctx))
                                Configuration.getInstance().userAgentValue = ctx.packageName
                                MapView(ctx).apply {
                                    setTileSource(TileSourceFactory.MAPNIK)
                                    setMultiTouchControls(true)
                                    controller.setZoom(12.0)
                                    controller.setCenter(GeoPoint(13.0827, 80.2707))
                                    mapViewRef = this
                                }
                            },
                            modifier = Modifier.fillMaxSize()
                        )

                        Icon(Icons.Default.LocationOn, contentDescription = "Target", tint = BrandOrange, modifier = Modifier.size(48.dp).align(Alignment.Center).offset(y = (-24).dp))

                        Button(
                            onClick = {
                                mapViewRef?.let { map ->
                                    val center = map.mapCenter
                                    try {
                                        val geocoder = Geocoder(context, Locale.getDefault())
                                        val addresses = geocoder.getFromLocation(center.latitude, center.longitude, 1)
                                        if (!addresses.isNullOrEmpty()) {
                                            region = addresses[0].locality ?: addresses[0].adminArea ?: "Unknown Region"
                                            nationality = addresses[0].countryName ?: "Unknown Country"
                                            Toast.makeText(context, "Map Location Saved!", Toast.LENGTH_SHORT).show()
                                            mapDialogVisible = false
                                        } else {
                                            Toast.makeText(context, "Could not resolve address", Toast.LENGTH_SHORT).show()
                                        }
                                    } catch (e: Exception) {
                                        Toast.makeText(context, "Network error resolving address", Toast.LENGTH_SHORT).show()
                                    }
                                }
                            },
                            modifier = Modifier.align(Alignment.BottomCenter).padding(16.dp).fillMaxWidth().height(48.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = BrandOrange), shape = RoundedCornerShape(16.dp)
                        ) {
                            Text("Confirm Pin Location", color = Color.White, fontWeight = FontWeight.Bold)
                        }

                        IconButton(onClick = { mapDialogVisible = false }, modifier = Modifier.align(Alignment.TopEnd).padding(8.dp).background(Color.White, CircleShape)) {
                            Icon(Icons.Default.Close, contentDescription = "Close", tint = Color.Black)
                        }
                    }
                }
            }
        }
    }
}

// NEW: Now accepts both Local URI and Server String URL
@Composable
fun ProfileAvatar(imageUri: Uri?, serverImageUri: String?, onClick: () -> Unit) {
    Box(contentAlignment = Alignment.BottomEnd, modifier = Modifier.size(120.dp)) {
        Box(modifier = Modifier.size(110.dp).clip(CircleShape).background(Color.White).border(3.dp, BrandYellow, CircleShape).align(Alignment.Center).shadow(10.dp, CircleShape), contentAlignment = Alignment.Center) {
            if (imageUri != null) {
                AsyncImage(model = imageUri, contentDescription = "Pic", contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
            } else if (serverImageUri != null) {
                // Crossfade animation added here!
                AsyncImage(
                    model = ImageRequest.Builder(LocalContext.current)
                        .data(serverImageUri)
                        .crossfade(true)
                        .build(),
                    contentDescription = "Pic", contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()
                )
            } else {
                Icon(Icons.Default.Person, contentDescription = "Avatar", tint = Color(0xFFE0E0E0), modifier = Modifier.size(70.dp))
            }
        }
        Box(modifier = Modifier.size(36.dp).offset((-4).dp, (-4).dp).shadow(6.dp, CircleShape).clip(CircleShape).background(BrandOrange).border(2.dp, Color.White, CircleShape).clickable { onClick() }, contentAlignment = Alignment.Center) {
            Icon(Icons.Default.PhotoCamera, "Change", tint = Color.White, modifier = Modifier.size(18.dp))
        }
    }
}

@Composable
fun ProfileDetailItem(icon: ImageVector, label: String, value: String, showEdit: Boolean = true, onClick: () -> Unit) {
    Surface(
        modifier = Modifier.fillMaxWidth().shadow(4.dp, RoundedCornerShape(20.dp), spotColor = Color(0x1A000000)).clip(RoundedCornerShape(20.dp)).clickable(enabled = showEdit) { onClick() },
        color = Color.White
    ) {
        Row(modifier = Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(modifier = Modifier.size(48.dp).background(Color(0xFFFFF8F0), RoundedCornerShape(14.dp)), contentAlignment = Alignment.Center) {
                Icon(icon, null, tint = BrandOrange, modifier = Modifier.size(24.dp))
            }
            Spacer(modifier = Modifier.width(16.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(label, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray, letterSpacing = 0.5.sp)
                Spacer(modifier = Modifier.height(4.dp))
                Text(value, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = if (showEdit) TextPrimary else Color.Gray)
            }
            if (showEdit) Icon(Icons.Outlined.Edit, "Edit", tint = BrandYellow, modifier = Modifier.size(22.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EditProfileDialog(label: String, initialValue: String, errorText: String, onDismiss: () -> Unit, onSave: (String) -> Unit) {
    var textValue by remember { mutableStateOf(initialValue) }
    Dialog(onDismissRequest = onDismiss) {
        Surface(shape = RoundedCornerShape(24.dp), color = Color.White, modifier = Modifier.fillMaxWidth().padding(16.dp).shadow(24.dp, RoundedCornerShape(24.dp))) {
            Column(modifier = Modifier.padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Update $label", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                Spacer(modifier = Modifier.height(24.dp))
                OutlinedTextField(
                    value = textValue, onValueChange = { textValue = it }, singleLine = true, isError = errorText.isNotEmpty(),
                    modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp),
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = BrandOrange, cursorColor = BrandOrange, errorBorderColor = Color.Red)
                )
                if (errorText.isNotEmpty()) Text(errorText, color = Color.Red, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp).align(Alignment.Start))
                Spacer(modifier = Modifier.height(32.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    TextButton(onClick = onDismiss, modifier = Modifier.weight(1f)) { Text("Cancel", color = Color.Gray, fontWeight = FontWeight.Bold) }
                    Spacer(modifier = Modifier.width(16.dp))
                    Button(onClick = { onSave(textValue) }, modifier = Modifier.weight(1f).height(48.dp), colors = ButtonDefaults.buttonColors(containerColor = BrandOrange), shape = RoundedCornerShape(12.dp)) { Text("Save", color = Color.White, fontWeight = FontWeight.Bold) }
                }
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
fun ProfilePreview() { VitasyncTheme { ProfileScreen() } }