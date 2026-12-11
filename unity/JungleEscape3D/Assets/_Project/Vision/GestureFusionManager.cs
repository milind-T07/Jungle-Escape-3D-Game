using System;
using UnityEngine;
using JungleEscape.Core;

namespace JungleEscape.Vision
{
    /// <summary>
    /// Top-level Unity Multi-Modal AI Gesture Fusion Engine combining:
    /// Finger Only, Hand Gesture Only, Face/Head Only, Body Gesture Only, Combined Mode,
    /// Keyboard, and Mouse/Touch with priority arbitration and duplicate command suppression.
    /// </summary>
    public sealed class GestureFusionManager : MonoBehaviour
    {
        public GestureSettingsManager Settings { get; } = new GestureSettingsManager();
        public HandTrackingManager HandTracker { get; } = new HandTrackingManager();
        public HandPoseRecognizer HandPose { get; } = new HandPoseRecognizer();
        public FingerGestureRecognizer Finger { get; } = new FingerGestureRecognizer();
        public FaceTrackingManager FaceTracker { get; } = new FaceTrackingManager();
        public HeadGestureRecognizer Head { get; } = new HeadGestureRecognizer();
        public BodyTrackingManager Body { get; } = new BodyTrackingManager();
        public GestureCalibrationManager Calibration { get; } = new GestureCalibrationManager();

        private IMediaPipeBackend _backend;
        private CameraManager _camera;
        private ControlMode _activeMode = ControlMode.Keyboard;
        private float _lastDispatchMs = -10000f;
        private GameSemanticCommand _lastDispatchCmd = GameSemanticCommand.None;

        public event Action<PlayerAction> OnPlayerAction;
        public event Action<GameSemanticCommand, string> OnSemanticCommand;

        private void Awake()
        {
            Finger.OnAction += a => DispatchSemantic(ActionToCommand(a), "Finger");
            Head.OnAction += a => DispatchSemantic(ActionToCommand(a), "Head");
            HandPose.OnPoseCommand += ev => DispatchSemantic(ev.Command, $"HandPose:{ev.PoseName}");
            FaceTracker.OnFaceCommand += (cmd, tag) => DispatchSemantic(cmd, tag);
            Body.OnBodyCommand += (cmd, tag) => DispatchSemantic(cmd, tag);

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
            _camera = new CameraManager(_backend);
        }

        public void ActivateMode(ControlMode mode)
        {
            _activeMode = mode;
            if (mode == ControlMode.Keyboard || mode == ControlMode.MouseTouch)
            {
                _camera.StopStream();
                return;
            }

            bool needHand = mode == ControlMode.Finger || mode == ControlMode.HandPose || mode == ControlMode.Combined;
            bool needFace = mode == ControlMode.Head || mode == ControlMode.Combined;
            bool needPose = mode == ControlMode.Body;

            Finger.SetHorizontalOnly(mode == ControlMode.Combined);
            Head.SetVerticalOnly(mode == ControlMode.Combined);
            _camera.StartStream(needHand, needFace, needPose);
        }

        public void RecalibrateAll()
            => Calibration.ConfirmNeutral(Finger, Head, Body);

        private void Update()
        {
            if (_backend == null || !_backend.IsRunning) return;

            float nowMs = Time.unscaledTime * 1000f;
            _backend.PollLatestLandmarks(Finger, Head, Body, Settings, nowMs);

            if (_activeMode == ControlMode.HandPose || _activeMode == ControlMode.Combined)
                HandPose.Evaluate(HandTracker.Hands, Settings, nowMs);
        }

        private void DispatchSemantic(GameSemanticCommand cmd, string source)
        {
            if (cmd == GameSemanticCommand.None) return;

            float nowMs = Time.unscaledTime * 1000f;
            if (cmd == _lastDispatchCmd && (nowMs - _lastDispatchMs) < 180f)
                return; // Prevent duplicate/conflicting triggers across fused modalities

            _lastDispatchCmd = cmd;
            _lastDispatchMs = nowMs;

            Calibration.RecordVerifiedCommand(cmd);
            OnSemanticCommand?.Invoke(cmd, source);

            if (cmd == GameSemanticCommand.Left) OnPlayerAction?.Invoke(PlayerAction.Left);
            else if (cmd == GameSemanticCommand.Right) OnPlayerAction?.Invoke(PlayerAction.Right);
            else if (cmd == GameSemanticCommand.Jump) OnPlayerAction?.Invoke(PlayerAction.Jump);
            else if (cmd == GameSemanticCommand.Slide) OnPlayerAction?.Invoke(PlayerAction.Slide);
        }

        private static GameSemanticCommand ActionToCommand(PlayerAction a) => a switch
        {
            PlayerAction.Left => GameSemanticCommand.Left,
            PlayerAction.Right => GameSemanticCommand.Right,
            PlayerAction.Jump => GameSemanticCommand.Jump,
            PlayerAction.Slide => GameSemanticCommand.Slide,
            _ => GameSemanticCommand.None
        };

        private void OnDestroy() => _camera?.Dispose();
    }
}
