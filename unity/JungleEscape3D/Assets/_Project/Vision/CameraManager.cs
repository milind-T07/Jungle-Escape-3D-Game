using System;
using UnityEngine;

namespace JungleEscape.Vision
{
    public enum CameraPermissionStatus
    {
        Idle,
        Requesting,
        Granted,
        Denied,
        NotFound,
        Error
    }

    /// <summary>
    /// Manages local camera capture lifecycle across WebGL browser and native desktop/mobile backends.
    /// Keeps all video frames strictly in memory; never records or uploads webcam streams.
    /// </summary>
    public sealed class CameraManager : IDisposable
    {
        private readonly IMediaPipeBackend _backend;

        public CameraPermissionStatus PermissionStatus { get; private set; } = CameraPermissionStatus.Idle;
        public string LastErrorMessage { get; private set; } = string.Empty;
        public bool IsRunning => _backend != null && _backend.IsRunning;

        public CameraManager(IMediaPipeBackend backend)
        {
            _backend = backend;
        }

        public bool StartStream(bool enableHand, bool enableFace, bool enablePose)
        {
            PermissionStatus = CameraPermissionStatus.Requesting;
            LastErrorMessage = string.Empty;

#if UNITY_EDITOR || UNITY_STANDALONE || UNITY_ANDROID || UNITY_IOS
            if (WebCamTexture.devices.Length == 0 && Application.platform != RuntimePlatform.LinuxEditor)
            {
                // Still allow native MediaPipe bridge to probe OS camera on headless/custom drivers
            }
#endif
            try
            {
                _backend.StartCamera(enableHand, enableFace, enablePose);
                PermissionStatus = _backend.IsRunning ? CameraPermissionStatus.Granted : CameraPermissionStatus.Error;
                if (!_backend.IsRunning)
                    LastErrorMessage = "Unable to open camera stream.";
                return _backend.IsRunning;
            }
            catch (Exception ex)
            {
                PermissionStatus = CameraPermissionStatus.Error;
                LastErrorMessage = ex.Message;
                return false;
            }
        }

        public void StopStream()
        {
            _backend?.StopCamera();
            if (PermissionStatus == CameraPermissionStatus.Granted)
                PermissionStatus = CameraPermissionStatus.Idle;
        }

        public void Dispose()
        {
            StopStream();
            _backend?.Dispose();
        }
    }
}
