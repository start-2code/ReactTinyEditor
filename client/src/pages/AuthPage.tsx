import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useLocation } from "wouter";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useUser } from "@/hooks/use-user";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

const formSchema = z.object({
	username: z.string().min(3, "Username must be at least 3 characters"),
	password: z.string().min(6, "Password must be at least 6 characters"),
});

export default function AuthPage() {
	const [isLogin, setIsLogin] = useState(true);
	const { login, register } = useUser();
	const { toast } = useToast();
	const [, setLocation] = useLocation();

	const form = useForm<z.infer<typeof formSchema>>({
		resolver: zodResolver(formSchema),
		defaultValues: {
			username: "",
			password: "",
		},
	});

	const onSubmit = async (values: z.infer<typeof formSchema>) => {
		try {
			const result = await (isLogin ? login(values) : register(values));

			if (!result.ok) {
				toast({
					title: isLogin ? "Login failed" : "Registration failed",
					description: result.message,
					variant: "destructive",
				});
				return;
			}

			toast({
				title: isLogin ? "Login successful" : "Registration successful",
				description: isLogin ? "Welcome back!" : "Your account has been created",
			});

			if (isLogin) {
				setLocation("/");
			} else {
				setIsLogin(true);
			}
		} catch (error: any) {
			toast({
				title: "Error",
				description: error.message,
				variant: "destructive",
			});
		}
	};

	return (
		<div className="min-h-screen bg-gradient-to-b from-background to-muted flex items-center justify-center p-4">
			<Card className="w-full max-w-md">
				<CardHeader>
					<CardTitle>{isLogin ? "Login" : "Create Account"}</CardTitle>
					<CardDescription>
						{isLogin
							? "Welcome back! Please login to your account"
							: "Create a new account to start learning"}
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Form {...form}>
						<form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
							<FormField
								control={form.control}
								name="username"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Username</FormLabel>
										<FormControl>
											<Input {...field} />
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>
							<FormField
								control={form.control}
								name="password"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Password</FormLabel>
										<FormControl>
											<Input type="password" {...field} />
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>
							<div className="space-y-2">
								<Button
									type="submit"
									className="w-full"
									disabled={form.formState.isSubmitting}
								>
									{form.formState.isSubmitting ? (
										<>
											<Loader2 className="mr-2 h-4 w-4 animate-spin" />
											{isLogin ? "Logging in..." : "Creating account..."}
										</>
									) : isLogin ? (
										"Login"
									) : (
										"Create Account"
									)}
								</Button>
								<Button
									type="button"
									variant="ghost"
									className="w-full"
									onClick={() => setIsLogin(!isLogin)}
								>
									{isLogin
										? "Don't have an account? Sign up"
										: "Already have an account? Login"}
								</Button>
							</div>
						</form>
					</Form>
				</CardContent>
			</Card>
		</div>
	);
}