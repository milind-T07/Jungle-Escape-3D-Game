using System;

namespace JungleEscape.Vision
{
    internal sealed class LowPassFilter
    {
        private bool _initialized;
        private float _y;
        private float _s;

        public float LastRaw => _y;

        public float FilterWithAlpha(float value, float alpha)
        {
            float result;
            if (_initialized)
            {
                result = alpha * value + (1f - alpha) * _s;
            }
            else
            {
                result = value;
                _initialized = true;
            }
            _y = value;
            _s = result;
            return result;
        }

        public bool HasLastRaw => _initialized;

        public void Reset()
        {
            _initialized = false;
            _y = 0f;
            _s = 0f;
        }
    }

    /// <summary>
    /// Casiez et al. (CHI 2012) One Euro Filter for low-latency jitter suppression.
    /// </summary>
    public sealed class OneEuroFilter
    {
        private readonly float _minCutoff;
        private readonly float _beta;
        private readonly float _dCutoff;
        private readonly LowPassFilter _x = new LowPassFilter();
        private readonly LowPassFilter _dx = new LowPassFilter();
        private float? _lastTimeSec;

        public OneEuroFilter(float minCutoff = 1.4f, float beta = 0.08f, float dCutoff = 1.0f)
        {
            _minCutoff = minCutoff;
            _beta = beta;
            _dCutoff = dCutoff;
        }

        private static float Alpha(float cutoff, float dtSec)
        {
            float tau = 1f / (2f * (float)Math.PI * cutoff);
            return 1f / (1f + tau / Math.Max(dtSec, 1e-4f));
        }

        public float Filter(float value, float timestampSec)
        {
            float dt = _lastTimeSec.HasValue ? Math.Clamp(timestampSec - _lastTimeSec.Value, 1e-3f, 0.25f) : 1f / 30f;
            _lastTimeSec = timestampSec;

            float dValue = _x.HasLastRaw ? (value - _x.LastRaw) / dt : 0f;
            float edValue = _dx.FilterWithAlpha(dValue, Alpha(_dCutoff, dt));
            float cutoff = _minCutoff + _beta * Math.Abs(edValue);
            return _x.FilterWithAlpha(value, Alpha(cutoff, dt));
        }

        public void Reset()
        {
            _x.Reset();
            _dx.Reset();
            _lastTimeSec = null;
        }
    }

    public sealed class OneEuroFilter2D
    {
        private readonly OneEuroFilter _fx;
        private readonly OneEuroFilter _fy;

        public OneEuroFilter2D(float minCutoff = 1.4f, float beta = 0.08f)
        {
            _fx = new OneEuroFilter(minCutoff, beta);
            _fy = new OneEuroFilter(minCutoff, beta);
        }

        public (float x, float y) Filter(float x, float y, float timestampSec)
            => (_fx.Filter(x, timestampSec), _fy.Filter(y, timestampSec));

        public void Reset()
        {
            _fx.Reset();
            _fy.Reset();
        }
    }

    public sealed class OneEuroFilter3D
    {
        private readonly OneEuroFilter _fx;
        private readonly OneEuroFilter _fy;
        private readonly OneEuroFilter _fz;

        public OneEuroFilter3D(float minCutoff = 1.2f, float beta = 0.06f)
        {
            _fx = new OneEuroFilter(minCutoff, beta);
            _fy = new OneEuroFilter(minCutoff, beta);
            _fz = new OneEuroFilter(minCutoff, beta);
        }

        public (float x, float y, float z) Filter(float x, float y, float z, float timestampSec)
            => (_fx.Filter(x, timestampSec), _fy.Filter(y, timestampSec), _fz.Filter(z, timestampSec));

        public void Reset()
        {
            _fx.Reset();
            _fy.Reset();
            _fz.Reset();
        }
    }
}
