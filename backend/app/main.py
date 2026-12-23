import os

from fastapi import FastAPI
from app.database import Base, engine
from fastapi.middleware.cors import CORSMiddleware
import app.models  # noqa: F401 - register all SQLAlchemy models before create_all
from app.routers.academicrouter import router as academic_router
from app.routers.authrouter import router as auth_router
from app.routers.examrouter import router as exam_router
from app.routers.omrrouter import router as omr_router


cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
    if origin.strip()
]

app = FastAPI(title="AI School SaaS API",
              description="API for AI School SaaS",
              version="1.0.0")
 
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
app.include_router(academic_router)
app.include_router(exam_router)
app.include_router(omr_router)
