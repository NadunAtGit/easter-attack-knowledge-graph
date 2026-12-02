# Easter Sunday Attack Knowledge Graph
Knowledge graph of entities and relationships extracted from the Presidential
Commission of Inquiry report on the 21 April 2019 attacks (Sri Lanka).

Pipeline: PDF -> clean -> chunk -> NER + LLM extraction -> entity resolution -> Neo4j -> analytics

## Setup
    python -m venv .venv
    .\.venv\Scripts\Activate.ps1
    pip install -r requirements.txt
    python -m spacy download en_core_web_trf
    Copy-Item .env.example .env
    docker compose up -d
