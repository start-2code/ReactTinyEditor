import { Switch, Route, useLocation } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle, Loader2 } from "lucide-react";
import { Editor } from "@/pages/Editor";
import { QuizList } from "@/pages/QuizList";
import { SharedQuiz } from "@/pages/SharedQuiz";
import { SharedDashboard } from "@/pages/SharedDashboard";
import { useUser } from "@/hooks/use-user";
import AuthPage from "@/pages/auth-page";

function App() {
  const { user, isLoading } = useUser();
  const [location, setLocation] = useLocation();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-border" />
      </div>
    );
  }

  // Public routes that don't require authentication
  if (location === "/quiz/:id/share" || location === "/shared") {
    return (
      <Switch>
        <Route path="/quiz/:id/share" component={SharedQuiz} />
        <Route path="/shared" component={SharedDashboard} />
        <Route component={NotFound} />
      </Switch>
    );
  }

  // Protected routes that require authentication
  if (!user) {
    return <AuthPage />;
  }

  return (
    <Switch>
      <Route path="/" component={QuizList} />
      <Route path="/editor" component={Editor} />
      <Route path="/quiz/:id" component={Editor} />
      <Route component={NotFound} />
    </Switch>
  );
}

function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gray-50">
      <Card className="w-full max-w-md mx-4">
        <CardContent className="pt-6">
          <div className="flex mb-4 gap-2">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <h1 className="text-2xl font-bold text-gray-900">404 Page Not Found</h1>
          </div>

          <p className="mt-4 text-sm text-gray-600">
            The page you're looking for doesn't exist.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default App;