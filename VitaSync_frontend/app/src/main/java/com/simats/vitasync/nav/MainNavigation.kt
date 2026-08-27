package com.simats.vitasync.nav

import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.simats.vitasync.*
import com.simats.vitasync.ui.theme.BrandOrange
import com.simats.vitasync.ui.theme.BrandYellow
import java.net.URLDecoder

@Composable
fun MainScreenNavigation() {
    val navController = rememberNavController()
    val navBackStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = navBackStackEntry?.destination?.route

    // LOGIC: Only show bottom bar on the main 4 tabs
    val showBottomBar = currentRoute in listOf("home", "nutrition", "fitness", "profile")

    Scaffold(
        bottomBar = { if (showBottomBar) CustomBottomNavBar(navController = navController, currentRoute = currentRoute) },
        floatingActionButton = { if (showBottomBar) CustomFab(navController) },
        floatingActionButtonPosition = FabPosition.Center,
        containerColor = Color(0xFFFAFAFA)
    ) { innerPadding ->
        NavHost(
            navController = navController,
            startDestination = "home",
            modifier = Modifier.padding(innerPadding),
            enterTransition = {
                val bottomTabs = listOf("home", "nutrition", "fitness", "profile")
                if (targetState.destination.route in bottomTabs && initialState.destination.route in bottomTabs) {
                    androidx.compose.animation.EnterTransition.None
                } else if (targetState.destination.route?.startsWith("meal_detail") == true || targetState.destination.route?.startsWith("swap_meal") == true || targetState.destination.route in listOf("ai_coach", "macros_detail", "sleep_detail", "weekly_overview", "breathing")) {
                    slideIntoContainer(AnimatedContentTransitionScope.SlideDirection.Left, animationSpec = tween(300))
                } else {
                    fadeIn(animationSpec = tween(400))
                }
            },
            exitTransition = {
                val bottomTabs = listOf("home", "nutrition", "fitness", "profile")
                if (targetState.destination.route in bottomTabs && initialState.destination.route in bottomTabs) {
                    androidx.compose.animation.ExitTransition.None
                } else {
                    fadeOut(animationSpec = tween(400))
                }
            },
            popEnterTransition = {
                val bottomTabs = listOf("home", "nutrition", "fitness", "profile")
                if (targetState.destination.route in bottomTabs && initialState.destination.route in bottomTabs) {
                    androidx.compose.animation.EnterTransition.None
                } else {
                    fadeIn(animationSpec = tween(400))
                }
            },
            popExitTransition = {
                val bottomTabs = listOf("home", "nutrition", "fitness", "profile")
                if (targetState.destination.route in bottomTabs && initialState.destination.route in bottomTabs) {
                    androidx.compose.animation.ExitTransition.None
                } else if (initialState.destination.route?.startsWith("meal_detail") == true || initialState.destination.route?.startsWith("swap_meal") == true || initialState.destination.route in listOf("ai_coach", "macros_detail", "sleep_detail", "weekly_overview", "breathing")) {
                    slideOutOfContainer(AnimatedContentTransitionScope.SlideDirection.Right, animationSpec = tween(300))
                } else {
                    fadeOut(animationSpec = tween(400))
                }
            }
        ) {
            // Main Tabs
            composable("home") { HomeDashboardScreen(navController) }
            composable("nutrition") { NutritionScreen(navController) }
            composable("fitness") { FitnessScreen(navController) }
            composable("profile") { ProfileScreen() }

            // PHASE 39 CRASH FIX: Standard Free Scanner Route for the FAB (Explicitly pass nulls to bypass compiler bug)
            composable("scanner") {
                NeuralScannerScreen(
                    onBackClick = { navController.popBackStack() },
                    expectedFood = null,
                    expectedMealType = null
                )
            }

            // PHASE 39 CRASH FIX: Strict Auditor Route for the Nutrition Meal Cards
            composable("scanner_strict/{expectedFood}/{mealType}") { backStackEntry ->
                val expectedFood = backStackEntry.arguments?.getString("expectedFood")?.let { URLDecoder.decode(it, "UTF-8") }
                val mealType = backStackEntry.arguments?.getString("mealType")?.let { URLDecoder.decode(it, "UTF-8") }

                NeuralScannerScreen(
                    onBackClick = { navController.popBackStack() },
                    expectedFood = expectedFood,
                    expectedMealType = mealType
                )
            }

            composable("live_workout") {
                LiveWorkoutScreen(onEndSession = { navController.popBackStack() })
            }

            // Feature Sub-Screens
            composable("ai_coach") { AICoachScreen(navController) }

            // PHASE 39 CRASH FIX: Switched to Query Parameters for bulletproof integer passing!
            composable("macros_detail?intake={intake}&burned={burned}") { backStackEntry ->
                val intake = backStackEntry.arguments?.getString("intake")?.toFloatOrNull() ?: 0f
                val burned = backStackEntry.arguments?.getString("burned")?.toFloatOrNull() ?: 0f
                MacrosDetailScreen(navController, intake, burned)
            }

            composable("steps_detail") { StepsDetailScreen(navController) }
            composable("weekly_overview") { WeeklyOverviewScreen(navController) }

            // NEW: Breathing Screen
            // NEW: Breathing Screen
            composable("breathing") { BreathingScreen(navController) }

            // PHASE 26: Settings Ecosystem
            // PHASE 26: Settings Ecosystem
            // PHASE 26: Settings Ecosystem
            composable("settings") { SettingsScreen(navController) }

            // PHASE 27: Real Screen Integration
            composable("features") { FeaturesScreen(navController) }
            composable("about") { AboutScreen(navController) }
            composable("change_password") { ChangePasswordScreen(navController) }

            // PHASE 29: Notifications Toggle Screen
            composable("notifications") { NotificationScreen(navController) }

            // Ensure login route exists so we can logout to it
            composable("login") {
                // Assumes LoginActivity is handled via Intent, but if Compose:
                val context = androidx.compose.ui.platform.LocalContext.current
                LaunchedEffect(Unit) {
                    val intent = android.content.Intent(context, LoginActivity::class.java)
                    intent.flags = android.content.Intent.FLAG_ACTIVITY_NEW_TASK or android.content.Intent.FLAG_ACTIVITY_CLEAR_TASK
                    context.startActivity(intent)
                }
            }

            // NEW: Swap Meal Screen
            composable("swap_meal/{mealType}/{targetCals}") { backStackEntry ->
                val mealType = backStackEntry.arguments?.getString("mealType") ?: "Breakfast"
                val targetCals = backStackEntry.arguments?.getString("targetCals")?.toIntOrNull() ?: 400
                SwapMealScreen(navController, mealType, targetCals)
            }

            // Meal Detail Screen
            composable("meal_detail/{mealName}/{mealDesc}/{mealCals}") { backStackEntry ->
                val mealName = URLDecoder.decode(backStackEntry.arguments?.getString("mealName") ?: "Unknown Meal", "UTF-8")
                val mealDesc = URLDecoder.decode(backStackEntry.arguments?.getString("mealDesc") ?: "No description provided.", "UTF-8")
                val mealCals = URLDecoder.decode(backStackEntry.arguments?.getString("mealCals") ?: "0 kcal", "UTF-8")

                MealDetailScreen(navController, mealName, mealDesc, mealCals)
            }
        }
    }
}

@Composable
fun CustomBottomNavBar(navController: NavHostController, currentRoute: String?) {
    val items = listOf(
        NavItem("home", "Home", Icons.Filled.Home, Icons.Outlined.Home),
        NavItem("nutrition", "Nutrition", Icons.Filled.Eco, Icons.Outlined.Eco),
        NavItem("spacer", "", Icons.Default.Home, Icons.Default.Home),
        NavItem("fitness", "Fitness", Icons.Filled.FitnessCenter, Icons.Outlined.FitnessCenter),
        NavItem("profile", "Profile", Icons.Filled.Person, Icons.Outlined.Person)
    )

    Surface(
        modifier = Modifier.fillMaxWidth().height(80.dp).shadow(20.dp, RoundedCornerShape(topStart = 30.dp, topEnd = 30.dp)),
        color = Color.White, shape = RoundedCornerShape(topStart = 30.dp, topEnd = 30.dp)
    ) {
        Row(modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            items.forEach { item ->
                if (item.route == "spacer") {
                    Spacer(modifier = Modifier.width(48.dp))
                } else {
                    val isSelected = currentRoute == item.route
                    Column(
                        modifier = Modifier
                            .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {
                                navController.navigate(item.route) {
                                    popUpTo(navController.graph.startDestinationId) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            }.padding(8.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(imageVector = if (isSelected) item.selectedIcon else item.unselectedIcon, contentDescription = item.label, tint = if (isSelected) BrandOrange else Color.LightGray, modifier = Modifier.size(26.dp))
                        Spacer(modifier = Modifier.height(4.dp))
                        if (isSelected) Box(modifier = Modifier.size(6.dp).clip(CircleShape).background(BrandOrange))
                        else Text(text = item.label, fontSize = 10.sp, color = Color.LightGray)
                    }
                }
            }
        }
    }
}

@Composable
fun CustomFab(navController: NavHostController) {
    Box(
        modifier = Modifier
            .offset(y = 40.dp)
            .size(64.dp)
            .shadow(12.dp, CircleShape, spotColor = BrandOrange)
            .clip(CircleShape)
            .background(Brush.linearGradient(listOf(BrandYellow, BrandOrange)))
            .clickable { navController.navigate("scanner") },
        contentAlignment = Alignment.Center
    ) {
        Icon(Icons.Default.PhotoCamera, contentDescription = "Camera", tint = Color.White, modifier = Modifier.size(28.dp))
    }
}

data class NavItem(val route: String, val label: String, val selectedIcon: ImageVector, val unselectedIcon: ImageVector)