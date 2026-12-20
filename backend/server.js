require('dotenv').config();

const express=require('express');
const cors=require('cors');
const mongoose=require('mongoose'); 
const app=express();
const authRoutes=require('./routes/authroutes');
const authMiddleware=require('./middleware/authMiddleware');
const studyplanRoutes=require('./routes/studyplanRoutes');
const getDashboardData=require('./routes/dashboardRoutes');
const progress=require('./routes/progressRoutes');
const askAIRoute=require('./routes/askAI');
const scheduleRoutes=require('./routes/scheduleRoutes');
const sessionRoutes=require('./routes/sessionRoutes');
const taskRoutes=require('./routes/taskRoutes');
const documentRoutes=require('./routes/documentRoutes');
const ragRoutes=require('./routes/ragRoutes');
const quizRoutes=require('./routes/quizRoutes');


const port = process.env.PORT || 5000;
const mongoURI=process.env.MONGO_URI;

app.use(cors());
app.use(express.json());  

app.use('/auth',authRoutes);
app.use('/studyplans', studyplanRoutes);
app.use('/api/schedules', scheduleRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/rag', ragRoutes);
app.use('/api/quizzes', quizRoutes);
app.get('/api/validate-token', authMiddleware, (req, res) => {
  res.status(200).json({ success: true });
});
app.get("/profile", authMiddleware, (req, res) => {
  res.json({ msg: "Protected route", user: req.user });
});
app.use('/dashboard', authMiddleware, getDashboardData);
app.use('/progress',progress);
app.use('/askAI',askAIRoute);

mongoose.connect(mongoURI,{
    useNewUrlParser: true,
    useUnifiedTopology: true,
})
.then(()=>console.log("MongoDB Connected"))
.catch(e=>console.log("MongoDB connection error:",e));

app.listen(port,()=>
{
    console.log(`Server is running at port ${port}`);
});

module.exports = app;