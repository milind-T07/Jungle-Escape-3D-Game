using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Pool;
using JungleEscape.Core;

namespace JungleEscape.Gameplay
{
    public sealed class WorldChunkPool : MonoBehaviour
    {
        [System.Serializable]
        public struct BiomePrefabEntry
        {
            public BiomeType biome;
            public GameObject solidChunkPrefab;
            public GameObject gapChunkPrefab;
        }

        [SerializeField] private BiomePrefabEntry[] biomeEntries;
        private readonly Dictionary<string, ObjectPool<GameObject>> _pools = new();
        private readonly List<GameObject> _activeChunks = new();

        private float _nextSpawnZ;
        private int _chunkCounter;

        public BiomeType ActiveBiome { get; private set; } = BiomeType.AncientJungle;

        public void ResetWorld()
        {
            foreach (var chunk in _activeChunks)
            {
                chunk.SetActive(false);
            }
            _activeChunks.Clear();
            _nextSpawnZ = 0f;
            _chunkCounter = 0;
            ActiveBiome = BiomeType.AncientJungle;
        }

        public List<GameObject> UpdateWorld(float playerZ)
        {
            var spawned = new List<GameObject>();

            while (_activeChunks.Count > 0 && _activeChunks[0].transform.position.z + GameConstants.ChunkLength < playerZ - 22f)
            {
                var old = _activeChunks[0];
                _activeChunks.RemoveAt(0);
                old.SetActive(false);
            }

            while (_nextSpawnZ < playerZ + 160f)
            {
                BiomeType biome = (BiomeType)((_chunkCounter / 6) % 8);
                bool withGap = _chunkCounter >= 4 &&
                    (biome == BiomeType.RiverBridges || biome == BiomeType.MountainCliffs || biome == BiomeType.AncientFireTemple) &&
                    Random.value < 0.28f;

                var chunk = SpawnChunk(biome, withGap);
                if (chunk != null) spawned.Add(chunk);
                _nextSpawnZ += GameConstants.ChunkLength;
                _chunkCounter++;
            }

            return spawned;
        }

        private GameObject SpawnChunk(BiomeType biome, bool withGap)
        {
            GameObject prefab = ResolvePrefab(biome, withGap);
            if (prefab == null) return null;

            string key = $"{biome}:{withGap}";
            if (!_pools.TryGetValue(key, out var pool))
            {
                pool = new ObjectPool<GameObject>(
                    () => Instantiate(prefab, transform),
                    go => go.SetActive(true),
                    go => go.SetActive(false),
                    go => Destroy(go),
                    false,
                    4,
                    16
                );
                _pools[key] = pool;
            }

            var instance = pool.Get();
            instance.transform.position = new Vector3(0f, 0f, _nextSpawnZ + GameConstants.ChunkLength * 0.5f);
            ActiveBiome = biome;
            _activeChunks.Add(instance);
            return instance;
        }

        private GameObject ResolvePrefab(BiomeType biome, bool withGap)
        {
            if (biomeEntries == null) return null;
            foreach (var entry in biomeEntries)
            {
                if (entry.biome == biome)
                    return withGap && entry.gapChunkPrefab != null ? entry.gapChunkPrefab : entry.solidChunkPrefab;
            }
            return biomeEntries.Length > 0 ? biomeEntries[0].solidChunkPrefab : null;
        }
    }
}
