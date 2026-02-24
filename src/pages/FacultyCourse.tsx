import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, Users, MessageSquare, Star, Award, FileText, Link } from "lucide-react";
import { toast } from "sonner";

interface Course {
  id: string;
  name: string;
  code: string;
  description: string;
}

interface ProjectGroup {
  id: string;
  name: string;
  max_members: number;
  members: { id: string; full_name: string; email: string }[];
}

interface Submission {
  id: string;
  title: string;
  description: string;
  file_url: string | null;
  submitted_at: string;
  group_name: string;
  submitted_by_name: string;
  faculty_feedback?: {
    marks: number;
    feedback: string;
  };
  peer_feedback_count: number;
}

const FacultyCourse = () => {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const { profile, loading } = useAuth();
  const [course, setCourse] = useState<Course | null>(null);
  const [groups, setGroups] = useState<ProjectGroup[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  
  const [gradeModal, setGradeModal] = useState<{ open: boolean; submissionId: string | null }>({ open: false, submissionId: null });
  const [gradeData, setGradeData] = useState({ marks: 0, feedback: "" });
  const [submittingGrade, setSubmittingGrade] = useState(false);

  useEffect(() => {
    if (!loading && !profile) {
      navigate("/faculty/auth");
    }
  }, [profile, loading, navigate]);

  useEffect(() => {
    if (courseId && profile) {
      fetchCourseData();
    }
  }, [courseId, profile]);

  const fetchCourseData = async () => {
    if (!courseId || !profile) return;

    // Fetch course
    const { data: courseData } = await supabase
      .from("courses")
      .select("*")
      .eq("id", courseId)
      .single();
    
    if (courseData) setCourse(courseData);

    // Fetch groups with members
    const { data: groupsData } = await supabase
      .from("project_groups")
      .select("id, name, max_members")
      .eq("course_id", courseId);

    if (groupsData) {
      const groupsWithMembers = await Promise.all(
        groupsData.map(async (group) => {
          const { data: members } = await supabase
            .from("group_members")
            .select("profiles(id, full_name, email)")
            .eq("group_id", group.id);
          
          return {
            ...group,
            members: members?.map((m: any) => m.profiles) || [],
          };
        })
      );
      setGroups(groupsWithMembers);
    }

    // Fetch submissions with feedback
    const { data: submissionsData } = await supabase
      .from("submissions")
      .select(`
        id, title, description, file_url, submitted_at,
        project_groups(name),
        profiles(full_name),
        faculty_feedback(marks, feedback),
        peer_feedback(id)
      `)
      .eq("course_id", courseId)
      .order("submitted_at", { ascending: false });

    if (submissionsData) {
      setSubmissions(submissionsData.map((s: any) => ({
        id: s.id,
        title: s.title,
        description: s.description,
        file_url: s.file_url,
        submitted_at: s.submitted_at,
        group_name: s.project_groups?.name || "Unknown",
        submitted_by_name: s.profiles?.full_name || "Unknown",
        faculty_feedback: s.faculty_feedback?.[0],
        peer_feedback_count: s.peer_feedback?.length || 0,
      })));
    }

    setLoadingData(false);
  };

  const handleSubmitGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !gradeModal.submissionId) return;

    setSubmittingGrade(true);
    
    // Check if feedback already exists
    const { data: existing } = await supabase
      .from("faculty_feedback")
      .select("id")
      .eq("submission_id", gradeModal.submissionId)
      .eq("faculty_id", profile.id)
      .maybeSingle();

    let error;
    if (existing) {
      // Update existing
      const result = await supabase
        .from("faculty_feedback")
        .update({ marks: gradeData.marks, feedback: gradeData.feedback })
        .eq("id", existing.id);
      error = result.error;
    } else {
      // Insert new
      const result = await supabase.from("faculty_feedback").insert({
        submission_id: gradeModal.submissionId,
        faculty_id: profile.id,
        marks: gradeData.marks,
        feedback: gradeData.feedback,
      });
      error = result.error;
    }
    
    setSubmittingGrade(false);

    if (error) {
      toast.error("Failed to submit grade");
    } else {
      toast.success("Grade submitted successfully!");
      setGradeData({ marks: 0, feedback: "" });
      setGradeModal({ open: false, submissionId: null });
      fetchCourseData();
    }
  };

  if (loading || loadingData) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">Loading...</div>
      </div>
    );
  }

  const totalStudents = groups.reduce((acc, g) => acc + g.members.length, 0);
  const emptySpots = groups.reduce((acc, g) => acc + (g.max_members - g.members.length), 0);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="gradient-hero">
        <div className="container mx-auto px-4 py-6">
          <Button
            variant="ghost"
            onClick={() => navigate("/faculty/dashboard")}
            className="text-primary-foreground/80 hover:text-primary-foreground hover:bg-primary-foreground/10 mb-4"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Dashboard
          </Button>
          {course && (
            <div>
              <span className="inline-flex items-center gap-2 bg-accent/20 text-accent-foreground px-3 py-1 rounded-full text-sm font-medium mb-2">
                {course.code}
              </span>
              <h1 className="text-3xl font-bold text-primary-foreground">{course.name}</h1>
              <p className="text-primary-foreground/70 mt-1">{course.description}</p>
            </div>
          )}
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-muted-foreground">Total Groups</p>
              <p className="text-2xl font-bold">{groups.length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-muted-foreground">Students Enrolled</p>
              <p className="text-2xl font-bold">{totalStudents}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-muted-foreground">Spots Available</p>
              <p className="text-2xl font-bold">{emptySpots}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-muted-foreground">Submissions</p>
              <p className="text-2xl font-bold">{submissions.length}</p>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="groups" className="animate-fade-in">
          <TabsList className="grid w-full grid-cols-2 mb-6">
            <TabsTrigger value="groups" className="gap-2">
              <Users className="w-4 h-4" />
              Student Groups
            </TabsTrigger>
            <TabsTrigger value="grading" className="gap-2">
              <Award className="w-4 h-4" />
              Grading & Feedback
            </TabsTrigger>
          </TabsList>

          {/* Groups Tab */}
          <TabsContent value="groups">
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {groups.map((group) => (
                <Card key={group.id}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg">{group.name}</CardTitle>
                      <span className={`text-sm font-medium px-2 py-1 rounded-full ${
                        group.members.length === group.max_members
                          ? "bg-success/10 text-success"
                          : group.members.length === 0
                          ? "bg-destructive/10 text-destructive"
                          : "bg-warning/10 text-warning"
                      }`}>
                        {group.members.length}/{group.max_members}
                      </span>
                    </div>
                    <CardDescription>
                      {group.members.length === group.max_members 
                        ? "Full" 
                        : group.members.length === 0 
                        ? "Empty" 
                        : `${group.max_members - group.members.length} spots left`}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {group.members.map((member) => (
                        <div key={member.id} className="flex items-center gap-2 text-sm p-2 bg-muted rounded-lg">
                          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center font-medium">
                            {member.full_name.charAt(0)}
                          </div>
                          <div>
                            <p className="font-medium">{member.full_name}</p>
                            <p className="text-xs text-muted-foreground">{member.email}</p>
                          </div>
                        </div>
                      ))}
                      {group.members.length === 0 && (
                        <p className="text-sm text-muted-foreground text-center py-4">No students have joined yet</p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* Grading Tab */}
          <TabsContent value="grading">
            <div className="space-y-4">
              {submissions.length === 0 ? (
                <Card className="text-center py-12">
                  <CardContent>
                    <MessageSquare className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                    <h3 className="text-lg font-semibold mb-2">No Submissions Yet</h3>
                    <p className="text-muted-foreground">Students haven't submitted any projects yet.</p>
                  </CardContent>
                </Card>
              ) : (
                submissions.map((submission) => (
                  <Card key={submission.id}>
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div>
                          <CardTitle className="text-lg">{submission.title}</CardTitle>
                          <CardDescription>
                            By {submission.submitted_by_name} • {submission.group_name} • 
                            {new Date(submission.submitted_at).toLocaleDateString()}
                          </CardDescription>
                        </div>
                        <div className="flex items-center gap-2">
                          {submission.faculty_feedback && (
                            <span className="bg-success/10 text-success px-3 py-1 rounded-full text-sm font-medium">
                              {submission.faculty_feedback.marks}/100
                            </span>
                          )}
                          <Dialog
                            open={gradeModal.open && gradeModal.submissionId === submission.id}
                            onOpenChange={(open) => {
                              setGradeModal({ open, submissionId: open ? submission.id : null });
                              if (open && submission.faculty_feedback) {
                                setGradeData({
                                  marks: submission.faculty_feedback.marks,
                                  feedback: submission.faculty_feedback.feedback,
                                });
                              }
                            }}
                          >
                            <DialogTrigger asChild>
                              <Button variant={submission.faculty_feedback ? "outline" : "hero"} size="sm">
                                <Award className="w-4 h-4 mr-2" />
                                {submission.faculty_feedback ? "Edit Grade" : "Grade"}
                              </Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader>
                                <DialogTitle>Grade Submission</DialogTitle>
                                <DialogDescription>
                                  Provide marks and feedback for "{submission.title}"
                                </DialogDescription>
                              </DialogHeader>
                              <form onSubmit={handleSubmitGrade} className="space-y-4 pt-4">
                                <div className="space-y-2">
                                  <Label htmlFor="marks">Marks (0-100)</Label>
                                  <Input
                                    id="marks"
                                    type="number"
                                    min="0"
                                    max="100"
                                    value={gradeData.marks}
                                    onChange={(e) => setGradeData({ ...gradeData, marks: parseInt(e.target.value) || 0 })}
                                    required
                                  />
                                </div>
                                <div className="space-y-2">
                                  <Label htmlFor="feedback">Feedback</Label>
                                  <Textarea
                                    id="feedback"
                                    placeholder="Provide detailed feedback..."
                                    rows={4}
                                    value={gradeData.feedback}
                                    onChange={(e) => setGradeData({ ...gradeData, feedback: e.target.value })}
                                    required
                                  />
                                </div>
                                <Button type="submit" variant="hero" className="w-full" disabled={submittingGrade}>
                                  {submittingGrade ? "Submitting..." : "Submit Grade"}
                                </Button>
                              </form>
                            </DialogContent>
                          </Dialog>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-muted-foreground mb-4">{submission.description}</p>
                      
                      {submission.file_url && (
                        <a 
                          href={submission.file_url} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 text-sm text-accent hover:underline mb-4"
                        >
                          <FileText className="w-4 h-4" />
                          View Submitted Document
                        </a>
                      )}
                      
                      <div className="flex items-center gap-4 text-sm">
                        <span className="flex items-center gap-1 text-muted-foreground">
                          <Star className="w-4 h-4" />
                          {submission.peer_feedback_count} peer reviews
                        </span>
                        {submission.faculty_feedback && (
                          <span className="text-muted-foreground">
                            Faculty feedback: "{submission.faculty_feedback.feedback}"
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default FacultyCourse;
