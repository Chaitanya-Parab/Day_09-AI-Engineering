from functools import lru_cache

from sentence_transformers import SentenceTransformer


@lru_cache(maxsize=1)
def get_embedding_model() -> SentenceTransformer:
    # This open model runs locally; neither document text nor vectors leave this machine.
    return SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
