using System;
using System.Collections.Generic;

namespace JungleEscape.Vision
{
    public readonly struct CustomPosePrediction
    {
        public readonly string Label;
        public readonly float Confidence;
        public readonly string Reason;

        public CustomPosePrediction(string label, float confidence, string reason = "")
        {
            Label = label;
            Confidence = confidence;
            Reason = reason;
        }
    }

    public readonly struct FingerExtensionMetrics
    {
        public readonly float Thumb;
        public readonly float Index;
        public readonly float Middle;
        public readonly float Ring;
        public readonly float Pinky;
        public readonly float PinchStrength;
        public readonly float PinchDistNorm;

        public FingerExtensionMetrics(
            float thumb, float index, float middle, float ring, float pinky,
            float pinchStrength, float pinchDistNorm)
        {
            Thumb = thumb;
            Index = index;
            Middle = middle;
            Ring = ring;
            Pinky = pinky;
            PinchStrength = pinchStrength;
            PinchDistNorm = pinchDistNorm;
        }
    }

    /// <summary>
    /// Joint-angle + normalized 10-D hand pose classifier supporting all 7 poses
    /// (open_palm, closed_fist, thumbs_up, thumbs_down, victory, pointing, pinch)
    /// plus custom user-recorded templates.
    /// </summary>
    public sealed class CustomMLClassifier
    {
        private sealed class Prototype
        {
            public readonly string Label;
            public readonly float[] Vector;
            public Prototype(string label, float[] vector)
            {
                Label = label;
                Vector = vector;
            }
        }

        private readonly List<Prototype> _customPrototypes = new List<Prototype>();

        private static float Dist((float x, float y) a, (float x, float y) b)
        {
            float dx = a.x - b.x;
            float dy = a.y - b.y;
            return (float)Math.Sqrt(dx * dx + dy * dy);
        }

        private static float JointCos((float x, float y) a, (float x, float y) b, (float x, float y) c)
        {
            float abx = b.x - a.x, aby = b.y - a.y;
            float bcx = c.x - b.x, bcy = c.y - b.y;
            float magAB = (float)Math.Sqrt(abx * abx + aby * aby);
            float magBC = (float)Math.Sqrt(bcx * bcx + bcy * bcy);
            if (magAB < 1e-5f || magBC < 1e-5f) return 0f;
            return Math.Clamp((abx * bcx + aby * bcy) / (magAB * magBC), -1f, 1f);
        }

        public static FingerExtensionMetrics ExtractFingerMetrics((float x, float y)[] lm)
        {
            if (lm == null || lm.Length < 21) return default;
            var wrist = lm[0];
            float palmScale = Math.Max(0.04f, Dist(wrist, lm[9]));

            float Ext(int mcp, int pip, int dip, int tip)
            {
                float avgCos = (JointCos(lm[mcp], lm[pip], lm[dip]) + JointCos(lm[pip], lm[dip], lm[tip])) * 0.5f;
                float angleScore = Math.Clamp((avgCos - 0.15f) / 0.72f, 0f, 1f);
                float tipW = Dist(lm[tip], wrist);
                float pipW = Dist(lm[pip], wrist);
                float tipM = Dist(lm[tip], lm[mcp]);
                float radial = tipW > pipW * 1.03f ? Math.Clamp((tipM - palmScale * 0.28f) / (palmScale * 0.55f), 0f, 1f) : 0f;
                return Math.Clamp(angleScore * 0.65f + radial * 0.35f, 0f, 1f);
            }

            float tCos = (JointCos(lm[1], lm[2], lm[3]) + JointCos(lm[2], lm[3], lm[4])) * 0.5f;
            float tAngle = Math.Clamp((tCos - 0.35f) / 0.52f, 0f, 1f);
            float tDist = Math.Clamp(Math.Min(
                (Dist(lm[4], lm[17]) / palmScale - 0.65f) / 0.65f,
                (Dist(lm[4], lm[5]) / palmScale - 0.32f) / 0.55f), 0f, 1f);

            float thumb = Math.Clamp(tAngle * 0.45f + tDist * 0.55f, 0f, 1f);
            float index = Ext(5, 6, 7, 8);
            float middle = Ext(9, 10, 11, 12);
            float ring = Ext(13, 14, 15, 16);
            float pinky = Ext(17, 18, 19, 20);

            float pinchDist = Dist(lm[4], lm[8]) / palmScale;
            int openOuter = (middle >= 0.42f ? 1 : 0) + (ring >= 0.42f ? 1 : 0) + (pinky >= 0.42f ? 1 : 0);
            bool notFist = openOuter >= 2 || (middle + ring + pinky) / 3f >= 0.36f;
            float pinch = notFist ? Math.Clamp(1f - (pinchDist - 0.22f) / 0.28f, 0f, 1f) : 0f;

            return new FingerExtensionMetrics(thumb, index, middle, ring, pinky, pinch, pinchDist);
        }

        public static float[] ExtractHandFeatureVector((float x, float y)[] lm)
        {
            if (lm == null || lm.Length < 21) return new float[10];
            var m = ExtractFingerMetrics(lm);
            float palmScale = Math.Max(0.04f, Dist(lm[0], lm[9]));
            float idxX = Math.Clamp(((1f - lm[8].x) - (1f - lm[5].x)) / palmScale, -1f, 1f);
            float idxY = Math.Clamp((lm[8].y - lm[5].y) / palmScale, -1f, 1f);
            float thmY = Math.Clamp((lm[4].y - lm[2].y) / palmScale, -1f, 1f);
            float spread = Math.Clamp(Dist(lm[8], lm[20]) / (palmScale * 1.35f), 0f, 1f);

            return Normalize(new[]
            {
                m.Thumb, m.Index, m.Middle, m.Ring, m.Pinky,
                m.PinchStrength, spread, idxX, idxY, thmY
            });
        }

        private static float[] Normalize(float[] v)
        {
            float norm = 0f;
            for (int i = 0; i < v.Length; i++) norm += v[i] * v[i];
            norm = Math.Max(1e-6f, (float)Math.Sqrt(norm));
            var outVec = new float[v.Length];
            for (int i = 0; i < v.Length; i++) outVec[i] = v[i] / norm;
            return outVec;
        }

        private static float CosineSimilarity(float[] a, float[] b)
        {
            float dot = 0f, na = 0f, nb = 0f;
            int n = Math.Min(a.Length, b.Length);
            for (int i = 0; i < n; i++)
            {
                dot += a[i] * b[i];
                na += a[i] * a[i];
                nb += b[i] * b[i];
            }
            return dot / (Math.Max(1e-6f, (float)Math.Sqrt(na)) * Math.Max(1e-6f, (float)Math.Sqrt(nb)));
        }

        public void AddCustomSample(string label, (float x, float y)[] landmarks)
        {
            _customPrototypes.Add(new Prototype(label, ExtractHandFeatureVector(landmarks)));
        }

        public void ClearCustomSamples() => _customPrototypes.Clear();

        public CustomPosePrediction Classify((float x, float y)[] landmarks, float minConfidence = 0.62f)
        {
            if (landmarks == null || landmarks.Length < 21)
                return new CustomPosePrediction("none", 0f, "Invalid landmarks");

            if (_customPrototypes.Count > 0)
            {
                var feat = ExtractHandFeatureVector(landmarks);
                string bestCustom = "";
                float bestSim = 0f;
                foreach (var p in _customPrototypes)
                {
                    float sim = CosineSimilarity(feat, p.Vector);
                    if (sim > bestSim) { bestSim = sim; bestCustom = p.Label; }
                }
                if (bestSim >= 0.91f)
                    return new CustomPosePrediction(bestCustom, bestSim, $"CustomML cos={bestSim:F2}");
            }

            var m = ExtractFingerMetrics(landmarks);
            float palmScale = Math.Max(0.04f, Dist(landmarks[0], landmarks[9]));
            float thumbDY = (landmarks[4].y - landmarks[2].y) / palmScale;
            float spreadV = Dist(landmarks[8], landmarks[12]) / palmScale;

            string best = "none";
            float bestScore = minConfidence;
            string reason = "Below threshold";

            void Consider(string lbl, float score, string why)
            {
                if (score > bestScore) { bestScore = score; best = lbl; reason = why; }
            }

            if (m.PinchStrength >= 0.55f)
                Consider("pinch", 0.60f + m.PinchStrength * 0.38f, $"Pinch dist={m.PinchDistNorm:F2}");

            if (m.Index >= 0.62f && m.Middle >= 0.62f && m.Ring >= 0.58f && m.Pinky >= 0.52f)
            {
                float avg = (m.Thumb * 0.6f + m.Index + m.Middle + m.Ring + m.Pinky) / 4.6f;
                Consider("open_palm", Math.Min(0.98f, 0.55f + avg * 0.43f), $"Open all ext={avg:F2}");
            }

            if (m.Index <= 0.36f && m.Middle <= 0.34f && m.Ring <= 0.34f && m.Pinky <= 0.34f &&
                !(m.Thumb >= 0.48f && Math.Abs(thumbDY) >= 0.32f))
            {
                float curl = 1f - Math.Max(Math.Max(m.Index, m.Middle), Math.Max(m.Ring, m.Pinky));
                float guard = Math.Abs(thumbDY) < 0.45f ? 0.08f : -0.14f;
                Consider("closed_fist", Math.Clamp(0.52f + curl * 0.4f + guard, 0f, 0.96f), $"Fist curl={curl:F2}");
            }

            if (m.Thumb >= 0.5f && thumbDY < -0.34f && m.Index <= 0.44f && m.Middle <= 0.44f && m.Ring <= 0.44f && m.Pinky <= 0.46f)
                Consider("thumbs_up", Math.Min(0.97f, 0.64f + Math.Clamp((-thumbDY - 0.25f) / 0.55f, 0f, 1f) * 0.33f), "Thumb up");

            if (m.Thumb >= 0.48f && thumbDY > 0.32f && m.Index <= 0.44f && m.Middle <= 0.44f && m.Ring <= 0.44f && m.Pinky <= 0.46f)
                Consider("thumbs_down", Math.Min(0.97f, 0.64f + Math.Clamp((thumbDY - 0.22f) / 0.55f, 0f, 1f) * 0.33f), "Thumb down");

            if (m.Index >= 0.62f && m.Middle >= 0.62f && m.Ring <= 0.42f && m.Pinky <= 0.42f && spreadV >= 0.22f)
                Consider("victory", 0.56f + ((m.Index + m.Middle + (1f - m.Ring) + (1f - m.Pinky)) * 0.1f), "Victory");

            if (m.Index >= 0.65f && m.Middle <= 0.42f && m.Ring <= 0.42f && m.Pinky <= 0.42f)
                Consider("pointing", 0.55f + ((m.Index + (1f - m.Middle) + (1f - m.Ring)) / 3f) * 0.4f, "Pointing");

            return new CustomPosePrediction(best, best == "none" ? 0f : Math.Clamp(bestScore, 0f, 1f), reason);
        }
    }
}
