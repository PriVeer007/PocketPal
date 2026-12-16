package com.pocketpal.studentbudget

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class PocketPalHapticsModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private var vibrator: Vibrator? = null

  override fun getName(): String = "PocketPalHaptics"

  @ReactMethod
  fun startHoldVibration() {
    stopHoldVibration()
    val service = reactContext.getSystemService(Context.VIBRATOR_SERVICE)
    vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      (reactContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
    } else {
      @Suppress("DEPRECATION")
      service as Vibrator
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      vibrator?.vibrate(
        VibrationEffect.createWaveform(
          longArrayOf(0, 80, 120),
          0,
        ),
      )
    } else {
      @Suppress("DEPRECATION")
      vibrator?.vibrate(longArrayOf(0, 80, 120), 0)
    }
  }

  @ReactMethod
  fun stopHoldVibration() {
    vibrator?.cancel()
    vibrator = null
  }
}
