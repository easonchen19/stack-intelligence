"""Retrieval methods over a document corpus: random, popularity, keyword, BM25 (4 field variants),
semantic (dense cosine), hybrid (min-max fusion) and capability-aware (hybrid + capability boost).
All methods take the prompt only."""
from __future__ import annotations

import re
import time

import numpy as np
import scipy.sparse as sp
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, CountVectorizer

_TOK = re.compile(r"[a-z0-9]+")
STOP = frozenset(ENGLISH_STOP_WORDS)


def tokenize(text: str) -> list[str]:
    return [t for t in _TOK.findall((text or "").lower()) if len(t) > 1 and t not in STOP]


class BM25:
    def __init__(self, texts: list[str]):
        t0 = time.perf_counter()
        self.cv = CountVectorizer(tokenizer=tokenize, lowercase=False, token_pattern=None, dtype=np.float32)
        self.tf = self.cv.fit_transform(texts).tocsr()
        n = self.tf.shape[0]
        df = np.bincount(self.tf.indices, minlength=self.tf.shape[1])
        self.idf = np.log(1 + (n - df + 0.5) / (df + 0.5)).astype(np.float32)
        self.dl = np.asarray(self.tf.sum(axis=1)).ravel()
        self.avgdl = float(self.dl.mean()) or 1.0
        self.vocab = self.cv.vocabulary_
        self._w: dict = {}
        self.build_seconds = time.perf_counter() - t0

    def weights(self, k1: float, b: float) -> sp.csr_matrix:
        key = (k1, b)
        if key not in self._w:
            tf = self.tf.copy()
            norm = (k1 * (1 - b + b * self.dl / self.avgdl)).astype(np.float32)
            rows = np.repeat(np.arange(tf.shape[0]), np.diff(tf.indptr))
            tf.data = tf.data * (k1 + 1) / (tf.data + norm[rows])
            self._w[key] = (tf @ sp.diags(self.idf)).tocsc()
        return self._w[key]

    def query(self, q: str) -> np.ndarray:
        return np.array(sorted({self.vocab[t] for t in tokenize(q) if t in self.vocab}), dtype=np.int64)

    def scores(self, q: str, k1: float = 1.2, b: float = 0.75) -> np.ndarray:
        W = self.weights(k1, b)
        ids = self.query(q)
        if ids.size == 0:
            return np.zeros(W.shape[0], dtype=np.float32)
        return np.asarray(W[:, ids].sum(axis=1)).ravel()

    def nbytes(self, k1=1.2, b=0.75) -> int:
        W = self.weights(k1, b)
        return int(W.data.nbytes + W.indices.nbytes + W.indptr.nbytes)


class Keyword:
    def __init__(self, texts: list[str]):
        self.cv = CountVectorizer(tokenizer=tokenize, lowercase=False, token_pattern=None, binary=True, dtype=np.float32)
        self.X = self.cv.fit_transform(texts).tocsc()
        self.vocab = self.cv.vocabulary_

    def scores(self, q: str) -> np.ndarray:
        ids = sorted({self.vocab[t] for t in tokenize(q) if t in self.vocab})
        if not ids:
            return np.zeros(self.X.shape[0], dtype=np.float32)
        return np.asarray(self.X[:, ids].sum(axis=1)).ravel()


def minmax(s: np.ndarray, mask: np.ndarray | None = None) -> np.ndarray:
    v = s if mask is None else s[mask]
    if v.size == 0:
        return s
    lo, hi = float(v.min()), float(v.max())
    return (s - lo) / (hi - lo) if hi > lo else np.zeros_like(s)
