
-- Create user roles enum
CREATE TYPE public.user_role AS ENUM ('student', 'faculty');

-- Create profiles table
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'student',
  department TEXT,
  student_id TEXT,
  faculty_id TEXT,
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Create courses table
CREATE TABLE public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  description TEXT,
  faculty_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  max_group_size INTEGER DEFAULT 4,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Create project groups table
CREATE TABLE public.project_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  max_members INTEGER DEFAULT 4,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Create group members table
CREATE TABLE public.group_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID REFERENCES public.project_groups(id) ON DELETE CASCADE NOT NULL,
  student_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  UNIQUE(group_id, student_id),
  UNIQUE(student_id, group_id)
);

-- Create student course enrollment
CREATE TABLE public.enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE NOT NULL,
  enrolled_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  UNIQUE(student_id, course_id)
);

-- Create project submissions table
CREATE TABLE public.submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID REFERENCES public.project_groups(id) ON DELETE CASCADE NOT NULL,
  course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  file_url TEXT,
  submitted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  submitted_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Create peer feedback table
CREATE TABLE public.peer_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID REFERENCES public.submissions(id) ON DELETE CASCADE NOT NULL,
  reviewer_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  rating INTEGER CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  UNIQUE(submission_id, reviewer_id)
);

-- Create faculty feedback table
CREATE TABLE public.faculty_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID REFERENCES public.submissions(id) ON DELETE CASCADE NOT NULL,
  faculty_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  marks INTEGER CHECK (marks >= 0 AND marks <= 100),
  feedback TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  UNIQUE(submission_id, faculty_id)
);

-- Enable RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.peer_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_feedback ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view all profiles" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Courses policies
CREATE POLICY "Anyone can view courses" ON public.courses FOR SELECT USING (true);
CREATE POLICY "Faculty can create courses" ON public.courses FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles WHERE user_id = auth.uid() AND role = 'faculty')
);
CREATE POLICY "Faculty can update own courses" ON public.courses FOR UPDATE USING (
  faculty_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
);

-- Project groups policies
CREATE POLICY "Anyone can view groups" ON public.project_groups FOR SELECT USING (true);
CREATE POLICY "Faculty can create groups" ON public.project_groups FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles WHERE user_id = auth.uid() AND role = 'faculty')
);

-- Group members policies
CREATE POLICY "Anyone can view group members" ON public.group_members FOR SELECT USING (true);
CREATE POLICY "Students can join groups" ON public.group_members FOR INSERT WITH CHECK (
  student_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
);
CREATE POLICY "Students can leave groups" ON public.group_members FOR DELETE USING (
  student_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
);

-- Enrollments policies
CREATE POLICY "Anyone can view enrollments" ON public.enrollments FOR SELECT USING (true);
CREATE POLICY "Students can enroll" ON public.enrollments FOR INSERT WITH CHECK (
  student_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
);

-- Submissions policies
CREATE POLICY "Anyone can view submissions" ON public.submissions FOR SELECT USING (true);
CREATE POLICY "Students can create submissions" ON public.submissions FOR INSERT WITH CHECK (
  submitted_by IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
);
CREATE POLICY "Students can update own submissions" ON public.submissions FOR UPDATE USING (
  submitted_by IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
);

-- Peer feedback policies
CREATE POLICY "Anyone can view peer feedback" ON public.peer_feedback FOR SELECT USING (true);
CREATE POLICY "Students can give peer feedback" ON public.peer_feedback FOR INSERT WITH CHECK (
  reviewer_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
);
CREATE POLICY "Students can update own feedback" ON public.peer_feedback FOR UPDATE USING (
  reviewer_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
);

-- Faculty feedback policies
CREATE POLICY "Anyone can view faculty feedback" ON public.faculty_feedback FOR SELECT USING (true);
CREATE POLICY "Faculty can give feedback" ON public.faculty_feedback FOR INSERT WITH CHECK (
  faculty_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid() AND role = 'faculty')
);
CREATE POLICY "Faculty can update own feedback" ON public.faculty_feedback FOR UPDATE USING (
  faculty_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
);

-- Create function to handle new user
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, email, full_name, role)
  VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data ->> 'full_name', 'User'),
    COALESCE((new.raw_user_meta_data ->> 'role')::user_role, 'student')
  );
  RETURN new;
END;
$$;

-- Create trigger
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Insert default courses
INSERT INTO public.courses (name, code, description, max_group_size) VALUES
  ('Artificial Intelligence & Machine Learning', 'AIML', 'Learn AI/ML concepts, algorithms, and practical applications', 4),
  ('Database Management Systems', 'DBMS', 'Study database design, SQL, normalization, and transactions', 4),
  ('Operating Systems', 'OS', 'Explore OS concepts including process management, memory, and file systems', 4),
  ('Object Oriented Programming', 'OOPS', 'Master OOP principles using modern programming languages', 4);

-- Insert default project groups for each course
INSERT INTO public.project_groups (course_id, name, max_members)
SELECT c.id, 'Group ' || g.num, 4
FROM public.courses c
CROSS JOIN generate_series(1, 5) AS g(num);
