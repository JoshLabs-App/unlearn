import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// 正式签名：密钥与密码只在 ~/.config/android（→ APP/00/android），不进仓库
val signingPropsFile = File(System.getProperty("user.home"), ".config/android/unlearn-release.properties")
val signingProps = Properties().apply { if (signingPropsFile.exists()) signingPropsFile.inputStream().use { load(it) } }

android {
    namespace = "com.unlearn.decadeapart"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.unlearn.decadeapart"
        minSdk = 26
        targetSdk = 36
        versionCode = 4
        versionName = "2.0.2"
    }

    androidResources {
        ignoreAssetsPattern = "!.svn:!.git:!.ds_store:!*.scc:!CVS:!thumbs.db:!picasa.ini:!*~"
    }

    signingConfigs {
        create("release") {
            val ks = signingProps.getProperty("storeFile")?.let { File(it) }
            if (ks != null && ks.exists()) {
                storeFile = ks
                storePassword = signingProps.getProperty("storePassword")
                keyAlias = signingProps.getProperty("keyAlias")
                keyPassword = signingProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            val rel = signingConfigs.getByName("release")
            if (rel.storeFile != null) signingConfig = rel
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.webkit:webkit:1.12.1")
}
