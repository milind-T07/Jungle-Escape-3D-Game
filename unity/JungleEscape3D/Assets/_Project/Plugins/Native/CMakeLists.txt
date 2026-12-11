cmake_minimum_required(VERSION 3.20)
project(mediapipe_unity LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_library(mediapipe_unity SHARED MediaPipeUnityBridge.cpp)

if(APPLE AND NOT IOS)
  set_target_properties(mediapipe_unity PROPERTIES BUNDLE TRUE SUFFIX ".bundle")
endif()
