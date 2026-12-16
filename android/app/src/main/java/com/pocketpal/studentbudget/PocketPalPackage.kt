package com.pocketpal.studentbudget

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class PocketPalPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext):
    MutableList<NativeModule> = mutableListOf(PocketPalHapticsModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext):
    MutableList<ViewManager<*, *>> = mutableListOf()
}
