import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { GraduationCap, Users, BookOpen, MessageSquare } from "lucide-react";

const Index = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen gradient-hero">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <header className="flex justify-between items-center mb-16">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent flex items-center justify-center">
              <GraduationCap className="w-6 h-6 text-accent-foreground" />
            </div>
            <span className="text-xl font-bold text-primary-foreground">PeerReview</span>
          </div>
        </header>

        {/* Hero Section */}
        <main className="flex flex-col items-center text-center py-16 animate-fade-in">
          <div className="inline-flex items-center gap-2 bg-accent/20 text-accent-foreground px-4 py-2 rounded-full text-sm font-medium mb-6">
            <Users className="w-4 h-4" />
            Collaborative Learning Platform
          </div>
          
          <h1 className="text-4xl md:text-6xl font-bold text-primary-foreground mb-6 max-w-4xl leading-tight">
            Peer Review & Collaboration Platform for Students
          </h1>
          
          <p className="text-lg md:text-xl text-primary-foreground/80 mb-12 max-w-2xl">
            Work together on projects, review each other's work, and provide constructive feedback to enhance learning outcomes.
          </p>

          {/* Login Options */}
          <div className="flex flex-col sm:flex-row gap-4 mb-16">
            <Button
              variant="accent"
              size="xl"
              onClick={() => navigate("/student/auth")}
              className="min-w-[200px]"
            >
              <GraduationCap className="w-5 h-5" />
              Student Portal
            </Button>
            <Button
              variant="outline"
              size="xl"
              onClick={() => navigate("/faculty/auth")}
              className="min-w-[200px] bg-primary-foreground/10 border-primary-foreground/30 text-primary-foreground hover:bg-primary-foreground/20"
            >
              <Users className="w-5 h-5" />
              Faculty Portal
            </Button>
          </div>

          {/* Features */}
          <div className="grid md:grid-cols-3 gap-6 max-w-4xl w-full">
            <FeatureCard
              icon={<BookOpen className="w-6 h-6" />}
              title="Project Groups"
              description="Form teams, collaborate on projects, and submit work together"
            />
            <FeatureCard
              icon={<MessageSquare className="w-6 h-6" />}
              title="Peer Reviews"
              description="Give and receive constructive feedback from classmates"
            />
            <FeatureCard
              icon={<Users className="w-6 h-6" />}
              title="Faculty Evaluation"
              description="Get grades and professional feedback from instructors"
            />
          </div>
        </main>
      </div>
    </div>
  );
};

function FeatureCard({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="bg-primary-foreground/10 backdrop-blur-sm rounded-2xl p-6 text-left border border-primary-foreground/20 hover:bg-primary-foreground/15 transition-all duration-300 animate-slide-up">
      <div className="w-12 h-12 rounded-xl bg-accent/20 flex items-center justify-center mb-4 text-accent">
        {icon}
      </div>
      <h3 className="text-lg font-semibold text-primary-foreground mb-2">{title}</h3>
      <p className="text-primary-foreground/70 text-sm">{description}</p>
    </div>
  );
}

export default Index;
