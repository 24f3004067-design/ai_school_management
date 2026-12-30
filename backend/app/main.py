import os

from fastapi import FastAPI
from app.database import Base, engine
from fastapi.middleware.cors import CORSMiddleware
import app.models  # noqa: F401 - register all SQLAlchemy models before create_all
from app.routers.authrouter import router as auth_router
from app.routers.studentrouter import router as student_router
from app.routers.answer_key_routes import router as answer_key_router
from app.routers.exam import router as exam_router
from app.routers.omr_routes import router as omr_router

cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
    if origin.strip()
]

app = FastAPI(
    title="AI School SaaS API", description="API for AI School SaaS", version="1.0.0"
)

# Create the database tables if they don't exist
Base.metadata.create_all(bind=engine)


# Allow browser requests only from configured frontend origins.
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {"message": "AI School SaaS API is running"}


app.include_router(auth_router)
app.include_router(student_router)
app.include_router(exam_router)
app.include_router(answer_key_router)
app.include_router(omr_router)

