from fastapi import FastAPI
from app.database import Base, engine
from fastapi.middleware.cors import CORSMiddleware
from app.routers.authrouter import router as auth_router


app = FastAPI(title="AI School SaaS API",
              description="API for AI School SaaS",
              version="1.0.0")
 
# Create the database tables if they don't exist
Base.metadata.create_all(bind=engine) 

 
# Add CORS middleware to allow requests from any origin
app.add_middleware( 
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home(): 
    return {"message": "AI School SaaS API is running"}    

app.include_router(auth_router)
