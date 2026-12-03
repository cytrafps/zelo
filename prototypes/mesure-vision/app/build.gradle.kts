plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "fr.zelo.mesure"
    compileSdk = 36

    defaultConfig {
        applicationId = "fr.zelo.mesure"
        minSdk = 30          // marge thermique (getThermalHeadroom) et lecture vidéo image par image
        targetSdk = 35
        versionCode = 1
        versionName = "0.1"
        ndk { abiFilters += "arm64-v8a" }   // Pixel 9a : inutile d'embarquer les autres architectures
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("debug")   // installable directement, c'est un outil de mesure
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    androidResources { noCompress += "tflite" }
    lint { checkReleaseBuilds = false }   // le modèle est lu tel quel, sans décompression
}

kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

dependencies {
    val camerax = "1.5.1"
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.camera:camera-camera2:$camerax")
    implementation("androidx.camera:camera-lifecycle:$camerax")
    implementation("androidx.camera:camera-view:$camerax")
    // Vue route 3D : la même que l'app Zelo (Filament et son chargeur glTF). 1.75.1 : dernière version qui compile
    // avec le SDK 36 ; l'app Zelo (Expo, SDK 37) est en 1.81.0, sans différence pour ce code.
    implementation("com.google.android.filament:filament-android:1.75.1")
    implementation("com.google.android.filament:gltfio-android:1.75.1")
    implementation("com.google.ai.edge.litert:litert:2.4.1")
    implementation("com.google.ai.edge.litert:litert-gpu:2.4.1")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20260814")   // le vrai org.json : celui d'Android est vide dans les tests sur ordinateur
}
