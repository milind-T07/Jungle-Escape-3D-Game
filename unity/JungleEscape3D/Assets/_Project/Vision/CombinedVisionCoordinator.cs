using System;
using UnityEngine;
using JungleEscape.Core;

namespace JungleEscape.Vision
{
    /// <summary>
    /// Coordinates Finger-only, HandPose-only, Head-only, Body-only, and Combined modes
    /// across Native C++ and WebGL backends.
    /// </summary>
    public sealed class CombinedVisionCoordinator : MonoBehaviour
    {
        public FingerGestureRecognizer Finger { get; } = new FingerGestureRecognizer();
        public HeadGestureRecognizer Head { get; } = new HeadGestureRecognizer();
        public BodyTrackingManager Body { get; } = new BodyTrackingManager();
        public GestureSettingsManager Settings { get; } = new GestureSettingsManager();

        private IMediaPipeBackend _backend;
        private ControlMode _activeMode = ControlMode.Keyboard;

        public event Action<PlayerAction> OnAction;

        private void Awake()
        {
            Finger.OnAction += a => OnAction?.Invoke(a);
            Head.OnAction += a => OnAction?.Invoke(a);
            Body.OnBodyCommand += (cmd, _) =>
            {
                if (cmd == GameSemanticCommand.Left) OnAction?.Invoke(PlayerAction.Left);
                else if (cmd == GameSemanticCommand.Right) OnAction?.Invoke(PlayerAction.Right);
                else if (cmd == GameSemanticCommand.Jump) OnAction?.Invoke(PlayerAction.Jump);
                else if (cmd == GameSemanticCommand.Slide) OnAction?.Invoke(PlayerAction.Slide);
            };

#if UNITY_WEBGL && !UNITY_EDITOR
            _backend = new WebGLMediaPipeBackend();
#else
            string dir = System.IO.Path.Combine(Application.streamingAssetsPath, "MediaPipe");
            _backend = new NativeMediaPipeBackend(
                System.IO.Path.Combine(dir, "gesture_recognizer.task"),
                System.IO.Path.Combine(dir, "face_landmarker.task"),
                System.IO.Path.Combine(dir, "pose_landmarker_lite.task")
            );
#endif
        }

        public void ActivateMode(ControlMode mode)
        {
            _activeMode = mode;
            if (mode == ControlMode.Finger)
            {
                Finger.SetHorizontalOnly(false);
                _backend.StartCamera(enableHand: true, enableFace: false, enablePose: false);
            }
            else if (mode == ControlMode.HandPose)
            {
                Finger.SetHorizontalOnly(false);
                _backend.StartCamera(enableHand: true, enableFace: false, enablePose: false);
            }
            else if (mode == ControlMode.Head)
            {
                Head.SetVerticalOnly(false);
                _backend.StartCamera(enableHand: false, enableFace: true, enablePose: false);
            }
            else if (mode == ControlMode.Body)
            {
                _backend.StartCamera(enableHand: false, enableFace: false, enablePose: true);
            }
            else if (mode == ControlMode.Combined)
            {
                Finger.SetHorizontalOnly(true);
                Head.SetVerticalOnly(true);
                _backend.StartCamera(enableHand: true, enableFace: true, enablePose: false);
            }
            else
            {
                _backend.StopCamera();
            }
        }

        public void RecalibrateNeutral()
        {
            if (_activeMode == ControlMode.Finger || _activeMode == ControlMode.Combined)
                Finger.RecalibrateNeutral();
            if (_activeMode == ControlMode.Head || _activeMode == ControlMode.Combined)
                Head.RecalibrateNeutral();
            if (_activeMode == ControlMode.Body)
                Body.CalibrateNeutral();
        }

        private void Update()
        {
            if (_backend != null && _backend.IsRunning)
            {
                _backend.PollLatestLandmarks(Finger, Head, Body, Settings, Time.unscaledTime * 1000f);
            }
        }

        private void OnDestroy() => _backend?.Dispose();
    }
}
