import { useEffect, useState } from "react";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Timer, PauseCircle } from "lucide-react";
import { Progress } from "@/components/ui/progress";
interface QuizTimerProps {
	onTimeUp?: () => void;
	duration?: number; // in minutes
	breakInterval?: number; // in minutes
	breakDuration?: number; // in minutes
  stop?: boolean;
}



export default function QuizTimer({
	onTimeUp,
	duration = 10,
	breakInterval = 20,
	breakDuration = 5,
  stop = false,
}: QuizTimerProps) {
	const [timeLeft, setTimeLeft] = useState(duration * 60);
	const [timeSinceBreak, setTimeSinceBreak] = useState(0);
	const [showBreakDialog, setShowBreakDialog] = useState(false);
	const [isPaused, setIsPaused] = useState(false);

	useEffect(() => {
		if (stop || isPaused) return;

		const timer = setInterval(() => {
			setTimeLeft((prev) => {
				if (prev <= 0) {
					clearInterval(timer);
					onTimeUp?.();
					return 0;
				}
				return prev - 1;
			});

			if (!stop) { // Only update break time if timer isn't stopped
				setTimeSinceBreak((prev) => {
					if (prev >= breakInterval * 60) {
						setShowBreakDialog(true);
						setIsPaused(true);
						return 0;
					}
					return prev + 1;
				});
			}
		}, 1000);

		return () => clearInterval(timer);
	}, [breakInterval, onTimeUp, isPaused, stop]);

	const formatTime = (seconds: number) => {
		const minutes = Math.floor(seconds / 60);
		const remainingSeconds = seconds % 60;
		return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
	};

	const handleBreak = () => {
		setTimeout(() => {
			setShowBreakDialog(false);
			setIsPaused(false);
		}, breakDuration * 60 * 1000);
	};

	const skipBreak = () => {
		setShowBreakDialog(false);
		setIsPaused(false);
	};

	return (
		<>
		 <Progress value={(formatTime(timeLeft))} />
		<div className="flex items-center gap-2 text-sm">
			
			<div className="flex items-center gap-1.5">
				<Timer className="h-4 w-4" />
				<span>{stop ? `Time Taken: ${formatTime(duration * 60 - timeLeft)}` : `Time Left: ${formatTime(timeLeft)}`}</span>
			</div>
			{isPaused && (
				<div className="flex items-center gap-1.5 text-yellow-500">
					<PauseCircle className="h-4 w-4" />
					<span>Paused</span>
				</div>
			)}
			

			
			<AlertDialog open={showBreakDialog}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Time for a Break! 🎉</AlertDialogTitle>
						<AlertDialogDescription>
							You've been studying for {breakInterval} minutes. Taking regular breaks helps maintain focus and improves learning.
							We recommend a {breakDuration}-minute break.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel onClick={skipBreak}>Skip Break</AlertDialogCancel>
						<AlertDialogAction onClick={handleBreak}>Take Break</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div></>
	);
}