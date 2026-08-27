package com.simats.vitasync

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Send
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import com.simats.vitasync.apidata.ChatRequest
import com.simats.vitasync.service.RetrofitClient
import com.simats.vitasync.ui.theme.BrandOrange
import com.simats.vitasync.ui.theme.TextPrimary
import kotlinx.coroutines.launch

data class ChatMessage(val text: String, val isUser: Boolean)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AICoachScreen(navController: NavController) {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()
    val sharedPreferences = context.getSharedPreferences("VitaSyncPrefs", android.content.Context.MODE_PRIVATE)
    val currentUserId = sharedPreferences.getInt("USER_ID", -1)

    var textValue by remember { mutableStateOf("") }
    var chatHistory by remember { mutableStateOf(listOf<ChatMessage>()) }
    var isTyping by remember { mutableStateOf(false) }

    val listState = rememberLazyListState()

    val quickPrompts = listOf("Local Protein Diet", "15-min Workout", "Why am I tired?", "Hydration tips")

    val sendMessage = { message: String ->
        if (message.isNotBlank() && currentUserId != -1) {
            chatHistory = chatHistory + ChatMessage(message, true)
            textValue = ""
            isTyping = true

            // Auto-scroll
            coroutineScope.launch { listState.animateScrollToItem(chatHistory.size) }

            coroutineScope.launch {
                try {
                    val response = RetrofitClient.api.askAi(ChatRequest(currentUserId, message))
                    if (response.isSuccessful && response.body()?.status == "success") {
                        chatHistory = chatHistory + ChatMessage(response.body()?.reply ?: "", false)
                    } else {
                        chatHistory = chatHistory + ChatMessage("Sorry, I couldn't process that. Try again.", false)
                    }
                } catch (e: Exception) {
                    chatHistory = chatHistory + ChatMessage("Network Error.", false)
                } finally {
                    isTyping = false
                    coroutineScope.launch { listState.animateScrollToItem(chatHistory.size) }
                }
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("VitaSync AI Coach", fontWeight = FontWeight.Bold) },
                navigationIcon = { IconButton(onClick = { navController.popBackStack() }) { Icon(Icons.Default.ArrowBack, "Back") } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color(0xFFFAFAFA))
            )
        },
        containerColor = Color(0xFFFAFAFA)
    ) { padding ->
        Column(modifier = Modifier.fillMaxSize().padding(padding)) {
            LazyColumn(modifier = Modifier.weight(1f).fillMaxWidth().padding(16.dp), state = listState) {
                if (chatHistory.isEmpty()) {
                    item { Box(modifier = Modifier.fillParentMaxSize(), contentAlignment = Alignment.Center) { Text("Hi! I'm your VitaSync AI.\nAsk me for custom advice based on your profile!", color = Color.Gray, textAlign = androidx.compose.ui.text.style.TextAlign.Center) } }
                } else {
                    items(chatHistory) { msg ->
                        Row(modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = if (msg.isUser) Arrangement.End else Arrangement.Start) {
                            Surface(color = if (msg.isUser) BrandOrange else Color(0xFFE0F2F1), shape = RoundedCornerShape(16.dp)) {
                                Text(msg.text, color = if (msg.isUser) Color.White else TextPrimary, modifier = Modifier.padding(12.dp))
                            }
                        }
                    }
                    if (isTyping) {
                        item { Text("VitaSync AI is typing...", color = Color.Gray, fontSize = 12.sp, modifier = Modifier.padding(start = 8.dp, top = 8.dp)) }
                    }
                }
            }

            LazyRow(modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(quickPrompts) { prompt ->
                    Surface(shape = RoundedCornerShape(16.dp), color = Color(0xFFFFF3E0), modifier = Modifier.clickable { sendMessage(prompt) }) {
                        Text(prompt, fontSize = 12.sp, color = BrandOrange, modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp), fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            Row(modifier = Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = textValue, onValueChange = { textValue = it }, placeholder = { Text("Ask something...") },
                    modifier = Modifier.weight(1f), shape = RoundedCornerShape(24.dp), colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = BrandOrange, unfocusedBorderColor = Color.LightGray)
                )
                Spacer(modifier = Modifier.width(8.dp))
                Box(modifier = Modifier.size(50.dp).clip(CircleShape).background(BrandOrange).clickable { sendMessage(textValue) }, contentAlignment = Alignment.Center) {
                    Icon(Icons.Default.Send, contentDescription = "Send", tint = Color.White)
                }
            }
        }
    }
}