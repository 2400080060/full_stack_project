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
import { ArrowLeft, Users, Upload, MessageSquare, Check, Star, Link, FileText, Award } from "lucide-react";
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
  members: { id: string; full_name: string }[];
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
}

interface PeerFeedback {
  id: string;
  rating: number;
  comment: string;
  reviewer_name: string;
}

const StudentCourse = () => {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const { profile, loading } = useAuth();
  const [course, setCourse] = useState<Course | null>(null);
  const [groups, setGroups] = useState<ProjectGroup[]>([]);
  const [myGroup, setMyGroup] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  
  const [isSubmitOpen, setIsSubmitOpen] = useState(false);
  const [submitData, setSubmitData] = useState({ title: "", description: "", file_url: "" });
  const [submitting, setSubmitting] = useState(false);
  
  const [feedbackModal, setFeedbackModal] = useState<{ open: boolean; submissionId: string | null }>({ open: false, submissionId: null });
  const [feedbackData, setFeedbackData] = useState({ rating: 5, comment: "" });
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  useEffect(() => {
    if (!loading && !profile) {
      navigate("/student/auth");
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
            .select("profiles(id, full_name)")
            .eq("group_id", group.id);
          
          return {
            ...group,
            members: members?.map((m: any) => m.profiles) || [],
          };
        })
      );
      setGroups(groupsWithMembers);
      
      // Check if student is in a group
      const { data: membership } = await supabase
        .from("group_members")
        .select("group_id")
        .eq("student_id", profile.id);
      
      if (membership && membership.length > 0) {
        const inCourseGroup = groupsWithMembers.find(g => 
          g.members.some(m => m.id === profile.id)
        );
        if (inCourseGroup) setMyGroup(inCourseGroup.id);
      }
    }

    // Fetch submissions with faculty feedback
    const { data: submissionsData } = await supabase
      .from("submissions")
      .select(`
        id, title, description, file_url, submitted_at,
        project_groups(name),
        profiles(full_name),
        faculty_feedback(marks, feedback)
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
      })));
    }

    setLoadingData(false);
  };

  const handleJoinGroup = async (groupId: string) => {
    if (!profile) return;

    const { error } = await supabase.from("group_members").insert({
      group_id: groupId,
      student_id: profile.id,
    });

    if (error) {
      toast.error("Failed to join group");
    } else {
      toast.success("Joined group successfully!");
      setMyGroup(groupId);
      fetchCourseData();
    }
  };

  const handleSubmitProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !myGroup || !courseId) return;

    setSubmitting(true);
    const { error } = await supabase.from("submissions").insert({
      group_id: myGroup,
      course_id: courseId,
      title: submitData.title,
      description: submitData.description,
      file_url: submitData.file_url || null,
      submitted_by: profile.id,
    });
    setSubmitting(false);

    if (error) {
      toast.error("Failed to submit project");
    } else {
      toast.success("Project submitted successfully!");
      setSubmitData({ title: "", description: "", file_url: "" });
      setIsSubmitOpen(false);
      fetchCourseData();
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !feedbackModal.submissionId) return;

    setSubmittingFeedback(true);
    const { error } = await supabase.from("peer_feedback").insert({
      submission_id: feedbackModal.submissionId,
      reviewer_id: profile.id,
      rating: feedbackData.rating,
      comment: feedbackData.comment,
    });
    setSubmittingFeedback(false);

    if (error) {
      if (error.code === "23505") {
        toast.error("You have already reviewed this submission");
      } else {
        toast.error("Failed to submit feedback");
      }
    } else {
      toast.success("Feedback submitted!");
      setFeedbackData({ rating: 5, comment: "" });
      setFeedbackModal({ open: false, submissionId: null });
    }
  };

  if (loading || loadingData) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="gradient-hero">
        <div className="container mx-auto px-4 py-6">
          <Button
            variant="ghost"
            onClick={() => navigate("/student/dashboard")}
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
        <Tabs defaultValue="groups" className="animate-fade-in">
          <TabsList className="grid w-full grid-cols-3 mb-6">
            <TabsTrigger value="groups" className="gap-2">
              <Users className="w-4 h-4" />
              Project Groups
            </TabsTrigger>
            <TabsTrigger value="submit" className="gap-2">
              <Upload className="w-4 h-4" />
              Submit Project
            </TabsTrigger>
            <TabsTrigger value="feedback" className="gap-2">
              <MessageSquare className="w-4 h-4" />
              Peer Feedback
            </TabsTrigger>
          </TabsList>

          {/* Groups Tab */}
          <TabsContent value="groups">
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {groups.map((group) => (
                <Card key={group.id} className={`${myGroup === group.id ? "ring-2 ring-accent" : ""}`}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg">{group.name}</CardTitle>
                      <span className="text-sm text-muted-foreground">
                        {group.members.length}/{group.max_members}
                      </span>
                    </div>
                    <CardDescription>
                      {group.members.length === group.max_members ? "Full" : `${group.max_members - group.members.length} spots left`}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2 mb-4">
                      {group.members.map((member) => (
                        <div key={member.id} className="flex items-center gap-2 text-sm">
                          <div className="w-6 h-6 rounded-full bg-accent/10 flex items-center justify-center">
                            {member.full_name.charAt(0)}
                          </div>
                          <span>{member.full_name}</span>
                          {member.id === profile?.id && (
                            <span className="text-xs bg-accent text-accent-foreground px-2 py-0.5 rounded-full">You</span>
                          )}
                        </div>
                      ))}
                      {group.members.length === 0 && (
                        <p className="text-sm text-muted-foreground">No members yet</p>
                      )}
                    </div>
                    {!myGroup && group.members.length < group.max_members && (
                      <Button
                        variant="hero"
                        size="sm"
                        className="w-full"
                        onClick={() => handleJoinGroup(group.id)}
                      >
                        Join Group
                      </Button>
                    )}
                    {myGroup === group.id && (
                      <div className="flex items-center gap-2 text-success text-sm">
                        <Check className="w-4 h-4" />
                        You're in this group
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* Submit Tab */}
          <TabsContent value="submit">
            {!myGroup ? (
              <Card className="text-center py-12">
                <CardContent>
                  <Users className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">Join a Group First</h3>
                  <p className="text-muted-foreground">You need to join a project group before you can submit.</p>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>Submit Your Project</CardTitle>
                  <CardDescription>Upload your project work with a description</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmitProject} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="title">Project Title</Label>
                      <Input
                        id="title"
                        placeholder="e.g., AI Chatbot Implementation"
                        value={submitData.title}
                        onChange={(e) => setSubmitData({ ...submitData, title: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="file_url" className="flex items-center gap-2">
                        <Link className="w-4 h-4" />
                        PDF/Document Link (optional)
                      </Label>
                      <Input
                        id="file_url"
                        type="url"
                        placeholder="https://drive.google.com/... or PDF link"
                        value={submitData.file_url}
                        onChange={(e) => setSubmitData({ ...submitData, file_url: e.target.value })}
                      />
                      <p className="text-xs text-muted-foreground">Add a link to your PDF, Google Drive, or other document</p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="description">Description</Label>
                      <Textarea
                        id="description"
                        placeholder="Describe your project, approach, and key features..."
                        rows={6}
                        value={submitData.description}
                        onChange={(e) => setSubmitData({ ...submitData, description: e.target.value })}
                        required
                      />
                    </div>
                    <Button type="submit" variant="hero" disabled={submitting}>
                      {submitting ? "Submitting..." : "Submit Project"}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Feedback Tab */}
          <TabsContent value="feedback">
            <div className="space-y-4">
              {submissions.length === 0 ? (
                <Card className="text-center py-12">
                  <CardContent>
                    <MessageSquare className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                    <h3 className="text-lg font-semibold mb-2">No Submissions Yet</h3>
                    <p className="text-muted-foreground">Be the first to submit a project!</p>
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
                        <Dialog
                          open={feedbackModal.open && feedbackModal.submissionId === submission.id}
                          onOpenChange={(open) => setFeedbackModal({ open, submissionId: open ? submission.id : null })}
                        >
                          <DialogTrigger asChild>
                            <Button variant="outline" size="sm">
                              <Star className="w-4 h-4 mr-2" />
                              Give Feedback
                            </Button>
                          </DialogTrigger>
                          <DialogContent>
                            <DialogHeader>
                              <DialogTitle>Give Peer Feedback</DialogTitle>
                              <DialogDescription>
                                Review "{submission.title}" by {submission.submitted_by_name}
                              </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleSubmitFeedback} className="space-y-4 pt-4">
                              <div className="space-y-2">
                                <Label>Rating</Label>
                                <div className="flex gap-2">
                                  {[1, 2, 3, 4, 5].map((star) => (
                                    <button
                                      key={star}
                                      type="button"
                                      onClick={() => setFeedbackData({ ...feedbackData, rating: star })}
                                      className={`p-2 rounded-lg transition-colors ${
                                        star <= feedbackData.rating
                                          ? "text-warning"
                                          : "text-muted-foreground"
                                      }`}
                                    >
                                      <Star className="w-6 h-6 fill-current" />
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <div className="space-y-2">
                                <Label htmlFor="comment">Comments</Label>
                                <Textarea
                                  id="comment"
                                  placeholder="Provide constructive feedback..."
                                  rows={4}
                                  value={feedbackData.comment}
                                  onChange={(e) => setFeedbackData({ ...feedbackData, comment: e.target.value })}
                                  required
                                />
                              </div>
                              <Button type="submit" variant="hero" className="w-full" disabled={submittingFeedback}>
                                {submittingFeedback ? "Submitting..." : "Submit Feedback"}
                              </Button>
                            </form>
                          </DialogContent>
                        </Dialog>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-muted-foreground mb-3">{submission.description}</p>
                      
                      {submission.file_url && (
                        <a 
                          href={submission.file_url} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 text-sm text-accent hover:underline mb-3"
                        >
                          <FileText className="w-4 h-4" />
                          View Document
                        </a>
                      )}
                      
                      {submission.faculty_feedback && (
                        <div className="mt-4 p-4 bg-success/10 rounded-lg border border-success/20">
                          <div className="flex items-center gap-2 mb-2">
                            <Award className="w-4 h-4 text-success" />
                            <span className="font-semibold text-success">Faculty Feedback</span>
                            <span className="ml-auto bg-success/20 text-success px-2 py-0.5 rounded-full text-sm font-bold">
                              {submission.faculty_feedback.marks}/100
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground">{submission.faculty_feedback.feedback}</p>
                        </div>
                      )}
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

export default StudentCourse;
