import React, { useState, useRef } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { 
	Select, 
	SelectContent, 
	SelectItem, 
	SelectTrigger, 
	SelectValue 
} from '@/components/ui/select';

const HTMLEditor = ({ value, onChange }) => {
	const [showPreview, setShowPreview] = useState(false);
	const [selectedTag, setSelectedTag] = useState('p');
	const editorRef = useRef(null);

	const handleEditorChange = () => {
		if (editorRef.current) {
			const content = editorRef.current.innerHTML;
			onChange(content);
		}
	};

	const insertTag = () => {
		if (editorRef.current) {
			const selection = window.getSelection();
			const range = selection.getRangeAt(0);
			const tag = document.createElement(selectedTag);

			if (range.toString()) {
				tag.textContent = range.toString();
				range.deleteContents();
				range.insertNode(tag);
			} else {
				tag.innerHTML = `${selectedTag} tag`;
				range.insertNode(tag);
			}

			handleEditorChange();
		}
	};

	return (
		<div className="space-y-4">
			<div className="flex gap-4 items-center">
				<Select value={selectedTag} onValueChange={setSelectedTag}>
					<SelectTrigger className="w-[180px]">
						<SelectValue placeholder="Select HTML tag" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="p">Paragraph</SelectItem>
						<SelectItem value="h1">Heading 1</SelectItem>
						<SelectItem value="h2">Heading 2</SelectItem>
						<SelectItem value="h3">Heading 3</SelectItem>
						<SelectItem value="div">Div</SelectItem>
						<SelectItem value="span">Span</SelectItem>
						<SelectItem value="cloze">Cloze</SelectItem>
					</SelectContent>
				</Select>
				<Button onClick={insertTag}>Insert Tag</Button>
				<Button 
					variant="outline" 
					onClick={() => setShowPreview(!showPreview)}
				>
					{showPreview ? 'Edit' : 'Preview'}
				</Button>
			</div>

			{!showPreview ? (
				<div
					ref={editorRef}
					contentEditable
					onInput={handleEditorChange}
					dangerouslySetInnerHTML={{ __html: value }}
					className="min-h-[200px] p-4 border rounded-md bg-white overflow-auto focus:outline-none focus:ring-2 focus:ring-primary"
					style={{ whiteSpace: 'pre-wrap' }}
				/>
			) : (
				<Card className="p-4 min-h-[200px] prose max-w-none">
					<div dangerouslySetInnerHTML={{ __html: value }} />
				</Card>
			)}

			<div className="text-sm text-muted-foreground">
				Raw HTML: 
				<pre className="mt-2 p-2 bg-secondary rounded-md overflow-x-auto">
					{value}
				</pre>
			</div>
		</div>
	);
};

export default HTMLEditor;
