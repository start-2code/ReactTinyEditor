import { Switch, Route, useLocation } from "wouter";
import { Card } from "@/components/ui/card";
import { CardContent } from "@/components/ui/card";

import { Editor } from "@/pages/Editor";
import { QuizList } from "@/pages/QuizList";
import { SharedQuiz } from "@/pages/SharedQuiz";
import { SharedDashboard } from "@/pages/SharedDashboard";
import { useUser } from "./hooks/use-user";
import AuthPage from "./pages/AuthPage";
import { useEffect } from "react";

import { AlertCircle, Loader2 } from "lucide-react";
import { Navigation } from "@/components/Navigation";

function App() {
  const { user, isLoading } = useUser();
  const [location, setLocation] = useLocation();

  // Only redirect for protected routes
  useEffect(() => {
    if (!isLoading && !user) {
      // Only protect the editor routes and my-quizzes, allow shared quiz routes
      const protectedRoutes = ['/editor', '/my-quizzes'];
      const isProtectedRoute = protectedRoutes.some(route => location.startsWith(route));
      if (isProtectedRoute && location !== '/auth') {
        setLocation('/auth');
      }
    }
  }, [user, isLoading, location, setLocation]);

  if (isLoading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  return (
    <>
      <Navigation />
      <Switch>
        <Route path="/" component={SharedDashboard} />
        {user ? (
          <>
            <Route path="/my-quizzes" component={QuizList} />
            <Route path="/editor" component={Editor} />
            <Route path="/quiz/:id" component={Editor} />
          </>
        ) : (
          <Route path="/auth" component={AuthPage} />
        )}
        <Route path="/quiz/:id/share" component={SharedQuiz} />
        <Route component={NotFound} />
      </Switch>
    </>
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