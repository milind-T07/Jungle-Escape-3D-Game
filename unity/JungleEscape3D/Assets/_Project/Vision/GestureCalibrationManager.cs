using System;

namespace JungleEscape.Vision
{
    public enum CalibrationStep
    {
        CameraPermission,
        DetectSubjects,
        RecordNeutral,
        TestDirections,
        Complete
    }

    /// <summary>
    /// Guides multi-modal neutral calibration, custom sensitivity tuning, and directional validation.
    /// </summary>
    public sealed class GestureCalibrationManager
    {
        public CalibrationStep CurrentStep { get; private set; } = CalibrationStep.CameraPermission;
        public bool CalibratedLeft { get; private set; }
        public bool CalibratedRight { get; private set; }
        public bool CalibratedJump { get; private set; }
        public bool CalibratedSlide { get; private set; }

        public event Action<CalibrationStep> OnStepChanged;

        public void BeginGuidedCalibration()
        {
            ResetCalibration();
            SetStep(CalibrationStep.DetectSubjects);
        }

        public void ConfirmNeutral(
            FingerGestureRecognizer finger,
            HeadGestureRecognizer head,
            BodyTrackingManager body)
        {
            finger?.RecalibrateNeutral();
            head?.RecalibrateNeutral();
            body?.CalibrateNeutral();
            SetStep(CalibrationStep.TestDirections);
        }

        public void RecordVerifiedCommand(GameSemanticCommand cmd)
        {
            if (cmd == GameSemanticCommand.Left) CalibratedLeft = true;
            else if (cmd == GameSemanticCommand.Right) CalibratedRight = true;
            else if (cmd == GameSemanticCommand.Jump) CalibratedJump = true;
            else if (cmd == GameSemanticCommand.Slide) CalibratedSlide = true;

            if (CalibratedLeft && CalibratedRight && CalibratedJump && CalibratedSlide)
                SetStep(CalibrationStep.Complete);
        }

        public void ResetCalibration()
        {
            CalibratedLeft = false;
            CalibratedRight = false;
            CalibratedJump = false;
            CalibratedSlide = false;
            SetStep(CalibrationStep.CameraPermission);
        }

        private void SetStep(CalibrationStep step)
        {
            CurrentStep = step;
            OnStepChanged?.Invoke(step);
        }
    }
}
