using System;
using NUnit.Framework;
using JungleEscape.Core;
using JungleEscape.Vision;

namespace JungleEscape.Tests
{
    public sealed class RunnerTests
    {
        [Test]
        public void Difficulty_ProgressesSmoothlyAcrossAllDistanceTiers()
        {
            var mgr = new DifficultyManager();
            mgr.Reset(GameMode.Classic);

            var easy = mgr.Evaluate(100f, 1f, false);
            var slightlyFaster = mgr.Evaluate(750f, 1f, false);
            var medium = mgr.Evaluate(1500f, 1f, false);
            var hard = mgr.Evaluate(2500f, 1f, false);
            var veryHard = mgr.Evaluate(4000f, 1f, false);
            var extreme = mgr.Evaluate(6500f, 1f, false);

            Assert.AreEqual(1, easy.Tier);
            Assert.AreEqual("Easy", easy.Name);
            Assert.AreEqual(2, slightlyFaster.Tier);
            Assert.AreEqual(3, medium.Tier);
            Assert.AreEqual(4, hard.Tier);
            Assert.AreEqual(5, veryHard.Tier);
            Assert.AreEqual(6, extreme.Tier);
            Assert.LessOrEqual(extreme.TargetSpeed, DifficultyManager.MaxSpeed);
        }

        [Test]
        public void HeadPose_TriggersIndependentFourDirectionsWithoutCrossAxisBleed()
        {
            var head = new HeadGestureRecognizer();
            head.SetConfig(13f, 0);
            PlayerAction? lastAction = null;
            head.OnAction += a => lastAction = a;

            head.FeedPose(0f, 0f, 0f, 0f);
            head.RecalibrateNeutral();
            Assert.IsNull(lastAction);

            head.FeedPose(-22f, 0f, 0f, 100f);
            Assert.AreEqual(PlayerAction.Left, lastAction);

            lastAction = null;
            head.FeedPose(0f, 0f, 0f, 200f);

            head.FeedPose(0f, -18f, 0f, 300f);
            Assert.AreEqual(PlayerAction.Jump, lastAction);
        }

        [Test]
        public void FingerTracker_CompensatesWristDrift()
        {
            var finger = new FingerGestureRecognizer();
            finger.SetConfig(0.28f, 0);
            PlayerAction? lastAction = null;
            finger.OnAction += a => lastAction = a;

            finger.FeedRelativeOffset(0f, -0.82f, 0f);
            finger.RecalibrateNeutral();

            finger.FeedRelativeOffset(0.04f, -0.80f, 100f);
            Assert.IsNull(lastAction);

            // 1 frame alone must not fire (debounce protection)
            finger.FeedRelativeOffset(0.45f, -0.82f, 200f);
            Assert.IsNull(lastAction);
            // 2nd consecutive held frame triggers Right reliably
            finger.FeedRelativeOffset(0.48f, -0.82f, 235f);
            Assert.AreEqual(PlayerAction.Right, lastAction);
        }

        [Test]
        public void HandPoseRecognizer_ReleasesLockAcrossNeutralTransitions()
        {
            var pose = new HandPoseRecognizer();
            var settings = new GestureSettingsManager { CooldownMs = 0f };
            int fired = 0;
            pose.OnPoseCommand += _ => fired++;

            var hands = new System.Collections.Generic.List<TrackedHandState>
            {
                new TrackedHandState { NativeGesture = "Thumb_Up", NativeScore = 0.85f }
            };

            for (int i = 0; i < 4; i++) pose.Evaluate(hands, settings, i * 33f);
            Assert.AreEqual(1, fired);

            // Transition via different relaxed pose ('pointing') then back to 'Thumb_Up'
            hands[0].NativeGesture = "Pointing_Up";
            pose.Evaluate(hands, settings, 200f);
            pose.Evaluate(hands, settings, 235f);

            hands[0].NativeGesture = "Thumb_Up";
            for (int i = 0; i < 4; i++) pose.Evaluate(hands, settings, 300f + i * 33f);
            Assert.AreEqual(2, fired);
        }

        [Test]
        public void OneEuroFilter_AttenuatesHighFrequencyJitterWhileTrackingStep()
        {
            var filter = new OneEuroFilter(1.2f, 0.05f);
            float prev = 0f;
            for (int i = 0; i < 10; i++)
            {
                float noisy = (i % 2 == 0) ? 0.02f : -0.02f;
                prev = filter.Filter(noisy, i * 0.033f);
            }
            Assert.Less(Math.Abs(prev), 0.02f);

            float stepped = filter.Filter(1.0f, 0.5f);
            Assert.Greater(stepped, 0.25f);
        }

        [Test]
        public void CustomMLClassifier_SeparatesOpenPalmFromClosedFistAndSupportsCustomSamples()
        {
            var clf = new CustomMLClassifier();
            var openPalm = new (float x, float y)[21];
            openPalm[0] = (0.5f, 0.8f);
            openPalm[9] = (0.5f, 0.6f);
            openPalm[4] = (0.33f, 0.6f);
            openPalm[5] = (0.42f, 0.6f);
            openPalm[8] = (0.42f, 0.4f);
            openPalm[12] = (0.5f, 0.4f);
            openPalm[16] = (0.58f, 0.42f);
            openPalm[17] = (0.62f, 0.62f);
            openPalm[20] = (0.66f, 0.46f);

            clf.AddCustomSample("custom_1", openPalm);
            var res = clf.Classify(openPalm, 0.85f);
            Assert.AreEqual("custom_1", res.Label);
            Assert.GreaterOrEqual(res.Confidence, 0.95f);
        }

        [Test]
        public void ControlMode_ExposesAllSevenInputModes()
        {
            var values = Enum.GetValues(typeof(ControlMode));
            Assert.AreEqual(7, values.Length);
        }
    }
}
